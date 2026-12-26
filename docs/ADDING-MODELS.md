# Adding a licensed GLB or GLTF car

## 1. Check the licence

Make sure it allows use on a public website. Two separate things matter:

- **The 3D file.** "Royalty free" often forbids letting visitors download the model, and every web model can be downloaded. Look for wording that allows real-time or web use. For Creative Commons BY, show the credit it asks for on the site.
- **The car itself.** Real makers' names, badges and designs can be protected even when the 3D file is licensed. Get permission for commercial use.

## 2. Prepare the file

- Prefer one `.glb`. If you have `.gltf`, copy its `.bin` and textures next to it.
- Aim for under 300,000 triangles and 5 MB. This usually gets there:

```bash
npx @gltf-transform/cli optimize original.glb my-car.glb --compress meshopt --texture-compress webp --texture-size 2048 --join false --flatten false
```

`--join false --flatten false` keeps the wheels as separate objects so they can spin.

To see the names inside a file, run `npx @gltf-transform/cli inspect my-car.glb`, or drop it on a glTF viewer.

## 3. Describe it

Put the file in `frontend/public/models/` and edit `models.json` there. The key is the car's id from `shared/cars.json`:

```json
{
  "noctis-r": {
    "url": "my-car.glb",
    "type": "external",
    "length": 4.57,
    "rotateY": 90,
    "paint": ["Body_Paint"],
    "caliper": ["Caliper"],
    "wheels": ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]
  }
}
```

| Field | Meaning |
| --- | --- |
| `url` | File name inside `public/models/` |
| `type` | `external` for your own files |
| `length` | Real length in metres. The model is scaled to it, whatever its units |
| `rotateY` | Degrees to turn the model so its **nose points along +X**. Often 90, -90 or 180 |
| `paint`, `caliper`, `rim` | Parts of **material** names the colour options should control. Upper/lower case is ignored |
| `wheels` | Parts of **object** names for the wheels, one object per wheel |
| `replaceWheels` | `false` keeps the model's own wheels. They then don't spin, and the wheel options do nothing |
| `draco` | `true` if the file is Draco-compressed. Meshopt needs no setting |

The model is centred and set on the floor for you.

## 4. Add it as a fourth car (optional)

Copy one of the entries in `shared/cars.json`, change `id`, texts, prices and `physics`, and use the same id in `models.json`. The header, configurator and dashboard pick it up. Restart the API.

## If it doesn't look right

| What you see | Fix |
| --- | --- |
| One of the built-in shapes appears | The file didn't load. The browser console shows the reason |
| Car faces sideways or backwards | Change `rotateY` by 90 or 180 |
| Car is far too big or small | Something else is in the file, such as a ground plane. Delete it in Blender |
| Colours don't change | `paint` doesn't match a material name. The console says so |
| Wheels in the wrong place | Each name in `wheels` must match one object that holds only that wheel |
