import { modelBones } from '../../src/game/assets/models';
console.log(modelBones('zarnok' as never).map((b: unknown[]) => b[0]).join(', '));
