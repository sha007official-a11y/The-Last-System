import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CITY_GLTF_BASE_PATH } from '../assets/cityAssetCatalog.js';
import { resolveAssetUrl } from '../assets/assetUrl.js';

// Share fetched binary/image assets across glTF models that reference common textures.
THREE.Cache.enabled = true;

const MAX_TEXTURE_SIZE = 768;
const sharedTextureCache = new Map();
const sharedTextureRefCount = new Map();

/**
 * Downsample oversized textures at runtime and share GPU texture instances by source URL.
 * Does not modify any source asset files on disk.
 * @param {THREE.Texture} texture
 * @returns {THREE.Texture}
 */
function optimizeAndDeduplicateTexture(texture) {
  if (!texture || !texture.image) return texture;

  const srcKey = `${texture.image.currentSrc || texture.image.src || texture.uuid}|${texture.colorSpace}`;
  if (sharedTextureCache.has(srcKey)) {
    return sharedTextureCache.get(srcKey);
  }

  const { width, height } = texture.image;
  let result = texture;

  if (width > MAX_TEXTURE_SIZE || height > MAX_TEXTURE_SIZE) {
    const scale = MAX_TEXTURE_SIZE / Math.max(width, height);
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(texture.image, 0, 0, targetW, targetH);
      const resized = new THREE.CanvasTexture(canvas);
      resized.colorSpace = texture.colorSpace;
      resized.wrapS = texture.wrapS;
      resized.wrapT = texture.wrapT;
      resized.magFilter = texture.magFilter;
      resized.minFilter = texture.minFilter;
      resized.flipY = texture.flipY;
      resized.anisotropy = 4;
      resized.needsUpdate = true;
      texture.dispose();
      result = resized;
    }
  }

  sharedTextureCache.set(srcKey, result);
  return result;
}

function retainSharedTexture(tex) {
  if (!tex) return;
  sharedTextureRefCount.set(tex, (sharedTextureRefCount.get(tex) || 0) + 1);
}

/**
 * Loads and caches glTF models via Three.js GLTFLoader.
 * Strips engine-specific vertex mask attributes and deduplicates textures.
 */
export class AssetLoader {
  /**
   * @param {string} [basePath]
   * @param {{ textureResourcePath?: string, textureAliases?: Record<string, string> }} [options]
   */
  constructor(basePath = CITY_GLTF_BASE_PATH, { textureResourcePath = '', textureAliases = null } = {}) {
    const resolvedBasePath = resolveAssetUrl(basePath);
    const resolvedTextureResourcePath = textureResourcePath
      ? resolveAssetUrl(textureResourcePath)
      : '';
    this._basePath = resolvedBasePath;
    this._textureResourcePath = resolvedTextureResourcePath;

    if (resolvedTextureResourcePath) {
      const normalizedTexBase = resolvedTextureResourcePath.endsWith('/')
        ? resolvedTextureResourcePath
        : `${resolvedTextureResourcePath}/`;
      const manager = new THREE.LoadingManager();
      manager.setURLModifier((url) => {
        if (/\.png($|\?)/i.test(url)) {
          const cleanUrl = url.split('?')[0];
          const rawName = cleanUrl.substring(cleanUrl.lastIndexOf('/') + 1);
          const fileName = textureAliases?.[rawName] || rawName;
          return encodeURI(`${normalizedTexBase}${fileName}`);
        }
        return url;
      });
      this._loader = new GLTFLoader(manager);
    } else {
      this._loader = new GLTFLoader();
    }

    this._loader.setPath(encodeURI(resolvedBasePath));
    this._absoluteLoader = null;
    this._cache = new Map();
    this._ownedTextures = new Set();
  }

  /**
   * Load a single glTF asset relative to basePath (or an absolute public path).
   * Retries transient network/buffer failures and never caches rejected promises.
   * @param {string} filename
   * @param {{ isCityAsset?: boolean, maxRetries?: number }} [options]
   * @returns {Promise<THREE.Group>}
   */
  loadModel(filename, { isCityAsset = true, maxRetries = 2 } = {}) {
    const cacheKey = `${this._basePath}::${filename}`;
    if (this._cache.has(cacheKey)) {
      return this._cache.get(cacheKey);
    }

    const encodedFile = encodeURI(filename);
    const loadWithRetry = async () => {
      let lastError = null;
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const isAbsoluteUrl =
            filename.startsWith('/') || /^(?:https?:)?\/\//i.test(filename);
          const loader = isAbsoluteUrl
            ? (this._absoluteLoader || (this._absoluteLoader = new GLTFLoader()))
            : this._loader;
          const gltf = await loader.loadAsync(encodedFile);
          this._prepareTemplate(gltf.scene, { isCityAsset });
          if (gltf.animations && gltf.animations.length > 0) {
            gltf.scene.userData.animations = gltf.animations;
          }
          return gltf.scene;
        } catch (error) {
          lastError = error;
          if (attempt < maxRetries) {
            await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
          }
        }
      }
      throw lastError;
    };

    const promise = loadWithRetry().catch((error) => {
      // Never poison the cache with a rejected load so subsequent retries can recover
      if (this._cache.get(cacheKey) === promise) {
        this._cache.delete(cacheKey);
      }
      throw error;
    });

    this._cache.set(cacheKey, promise);
    return promise;
  }

  /**
   * Preload a map of named asset keys into a resolved template dictionary
   * using bounded concurrency to avoid saturating browser/dev-server connections.
   * @param {Record<string, string>} catalog
   * @param {{ isCityAsset?: boolean, concurrency?: number }} [options]
   * @returns {Promise<Record<string, THREE.Group>>}
   */
  async loadCatalog(catalog, { isCityAsset = true, concurrency = 8 } = {}) {
    const entries = Object.entries(catalog);
    const results = new Array(entries.length);
    const workerCount = Math.max(1, Math.min(concurrency, entries.length));
    let nextIndex = 0;

    const runWorker = async () => {
      while (nextIndex < entries.length) {
        const currentIndex = nextIndex++;
        const [key, filename] = entries[currentIndex];
        results[currentIndex] = [key, await this.loadModel(filename, { isCityAsset })];
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
    return Object.fromEntries(results);
  }

  /**
   * Create a fresh scene-ready clone from a cached template.
   * @param {THREE.Group} template
   * @param {{ castShadow?: boolean, receiveShadow?: boolean }} [options]
   * @returns {THREE.Object3D}
   */
  instantiate(template, { castShadow = true, receiveShadow = true } = {}) {
    const clone = template.clone(true);
    clone.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = castShadow;
      node.receiveShadow = receiveShadow;
    });
    return clone;
  }

  _prepareTemplate(root, { isCityAsset }) {
    root.traverse((node) => {
      if (!node.isMesh) return;

      // Godot/Unreal glTF exports store shader masks in COLOR_0 (e.g. curb wear).
      // Removing it prevents Three.js from multiplying vertex mask colors into albedo.
      if (node.geometry?.attributes?.color) {
        node.geometry.deleteAttribute('color');
      }

      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of materials) {
        if (!mat) continue;

        if (mat.vertexColors) {
          mat.vertexColors = false;
          mat.needsUpdate = true;
        }

        const textureSlots = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'];
        for (const slot of textureSlots) {
          if (mat[slot]) {
            const tex = optimizeAndDeduplicateTexture(mat[slot]);
            mat[slot] = tex;
            if (!this._ownedTextures.has(tex)) {
              this._ownedTextures.add(tex);
              retainSharedTexture(tex);
            }
          }
        }

        if (isCityAsset && mat.name && mat.name.startsWith('MI_FakeInterior_') && mat.map) {
          mat.emissive = new THREE.Color(0xb8c8ff);
          mat.emissiveMap = mat.map;
          mat.emissiveIntensity = 0.75;
        }

        if (mat.name === 'MI_Glass') {
          mat.roughness = 0.15;
          mat.metalness = 0.15;
        }
      }
    });
  }

  /**
   * Release cached glTF geometries, materials, and textures owned by this loader instance.
   */
  dispose() {
    for (const tex of this._ownedTextures) {
      const nextCount = (sharedTextureRefCount.get(tex) || 1) - 1;
      if (nextCount <= 0) {
        sharedTextureRefCount.delete(tex);
        for (const [key, val] of sharedTextureCache.entries()) {
          if (val === tex) {
            sharedTextureCache.delete(key);
          }
        }
        tex.dispose();
      } else {
        sharedTextureRefCount.set(tex, nextCount);
      }
    }
    this._ownedTextures.clear();

    for (const promise of this._cache.values()) {
      promise
        .then((root) => {
          root.traverse((node) => {
            if (!node.isMesh) return;
            node.geometry?.dispose();
            const mats = Array.isArray(node.material) ? node.material : [node.material];
            for (const m of mats) m?.dispose();
          });
        })
        .catch(() => {});
    }
    this._cache.clear();
  }
}
