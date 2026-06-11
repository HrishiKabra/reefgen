/**
 * A Segment is one tapered tube of coral skeleton: the atomic unit every
 * growth algorithm emits, and the thing that gets GPU-instanced (one unit
 * cylinder, scaled per instance to this length/radius).
 */

import * as THREE from 'three/webgpu';

export interface Segment {
  /** Base of the segment, in colony-local space. */
  position: THREE.Vector3;
  /** Orientation: the segment's axis is local +Y rotated by this. */
  quaternion: THREE.Quaternion;
  length: number;
  radius: number;
}
