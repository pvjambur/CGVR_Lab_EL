# Matrix panel notes (Part B experiment 2)

The panel makes the transformation maths visible. Examiners will look here, so it must be correct and readable.

## Live matrix

Furniture objects are direct children of the furniture group, which has an identity transform, so `object.matrix` equals the world matrix. Call `object.updateMatrix()` before reading. Three.js stores elements column-major, so row r, column c is `elements[c * 4 + r]`.

Display (the upright sofa from the fit-test demo, centred in the master bedroom doorway; values computed with three 0.183):

```
        [  0.00   1.00   0.00   2.93 ]      T = (2.93, 0.47, 4.00)
  M  =  [  0.00   0.00  -1.00   0.47 ]      R = (90.0, 90.0, 0.0) deg, order YXZ
        [ -1.00   0.00   0.00   4.00 ]      S = (1.00, 1.00, 1.00)
        [  0.00   0.00   0.00   1.00 ]
```

Note for the viva: T is the position of the object's origin, which sits on the sofa's base. After the tilt the base faces sideways, so T.x (2.93) differs from the sofa's visual centre (3.34). The worked point below makes this visible: the base corner p = [1.05, 0, 0.475, 1] maps to M x p = [2.93, 0.00, 2.95, 1], which is on the floor.

The translation column is highlighted in `--accent`, the 3x3 rotation-scale block in `--ink`, and the bottom row (0 0 0 1) in `--ink-2`, with a one-line caption: "Homogeneous 4x4: rotation and scale in the 3x3 block, translation in the last column."

A second line shows a worked point transform: the item's front-right-bottom corner in local space `p = [w/2, 0, d/2, 1]` and `M x p` in world space. It updates live.

## Apply matrix form

Inputs: tx, ty (plan y), elev, ry (deg), rx (deg), s (uniform). Button "Apply" builds the matrix explicitly, not through `object.position.set`:

```js
const T  = new THREE.Matrix4().makeTranslation(tx, elev, ty);
const Ry = new THREE.Matrix4().makeRotationY(degToRad(ry));
const Rx = new THREE.Matrix4().makeRotationX(degToRad(rx));
const S  = new THREE.Matrix4().makeScale(s, s, s);
const M  = new THREE.Matrix4().multiplyMatrices(T, Ry).multiply(Rx).multiply(S);   // M = T Ry Rx S
M.decompose(object.position, object.quaternion, object.scale);
object.rotation.setFromQuaternion(object.quaternion, 'YXZ');
```

Show the formula "M = T x Ry x Rx x S" above the result. Then commit to the store like any other edit (one undo step).

## Animate

Button "Animate to" takes the form values as a target and interpolates from the current transform over 1.2 s: lerp position, slerp quaternion, lerp scale, with the matrix panel updating every frame. This shows "simulate object movement" from the lab sheet. Commit once at the end.

## Viva lines this supports

- Why 4x4 and not 3x3: translation is not linear in 3D, so homogeneous coordinates add a fourth component to make it a matrix multiplication.
- Why order matters: T Ry Rx S scales first, then tilts, then turns, then moves. Changing the order changes the result (show it by swapping Rx and Ry in the form).
- Composite transform and hierarchy: a door leaf's world matrix is pivot matrix times leaf local matrix.
