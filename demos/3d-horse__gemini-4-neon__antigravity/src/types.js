/**
 * Shared contract constants for Equus — Interactive 3D Horse.
 * Coordinate convention:
 * - 1 unit = 1 meter
 * - Ground plane: y = 0
 * - Horse faces +Z, +Y up, +X is horse's left
 * - Withers ≈ 1.60m, overall length ≈ 2.4m
 */

export const GAITS = ['idle', 'walk', 'trot', 'canter', 'gallop'];

export const ACTIONS = ['rear', 'headShake', 'graze'];

export const COATS = ['bay', 'dappleGrey', 'chestnut', 'black', 'palomino'];

export const LIGHTING_PRESETS = ['golden', 'daylight', 'studio'];

export const CAMERA_PRESETS = ['hero', 'side', 'head', 'rear'];

export const DEFAULT_STATE = {
  gait: 'idle',
  speed: 1.0,
  paused: false,
  coat: 'bay',
  lighting: 'golden',
  cameraPreset: 'hero',
  autoOrbit: false,
  lookAt: true,
};
