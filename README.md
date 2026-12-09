# Survivalism

A 3D survival game that runs in the browser, built with [three.js](https://threejs.org/). Everything is generated in code: there are no image or model files. That covers the island, the textures, the trees, the animals, the characters and the sounds.

You can play in **first person** or **third person**. Press `V` to switch.

## Run it

```bash
npm install
npm run dev
```

Open the URL that Vite prints (usually http://localhost:5173) and click **Play**.

For a production build, run `npm run build`. The static site goes into `dist/`.

### URL options
| Option | Effect |
|---|---|
| `?quality=low` | Less grass, smaller shadow map, pixel ratio of 1. Use it on weaker GPUs. |
| `?time=0.9` | Sets the starting time of day (0–1; 0.25 = sunrise, 0.5 = noon, 0.75 = sunset). |
| `?autoplay` | Skips the menu and pointer lock. Used for automated testing. |

## Controls
| Key | Action |
|---|---|
| WASD | Move |
| Shift | Sprint (uses stamina) |
| Space | Jump, or swim up |
| Mouse | Look |
| Left click | Attack, chop or mine; eat or use the selected item; place a campfire |
| E | Interact: drink, pick berries, pick up sticks and stones, skin animals, cook meat at a fire |
| 1–8 / mouse wheel | Select a hotbar slot |
| Tab / I | Inventory and crafting |
| V | Switch between first and third person |
| M | Mute |
| Esc | Pause |

## Gameplay
- **Stats:** health, food, water, stamina and warmth. Food and water go down over time, and faster when you exert yourself. When food, water or warmth runs out, you lose health. You regenerate health when you are fed, watered and warm.
- **Day and night:** a full day lasts 14 minutes. Nights are dark and cold, and wolves roam further and hunt more aggressively. To stay warm, stand near a campfire, hold a torch or wear a fur coat.
- **Gathering:** chop trees for wood and mine rocks for stone. Hit bushes for fibre. Pick up sticks and stones from the ground. Press E at a bush to pick its berries. Drink at the shore. Resources respawn over time.
- **Hunting:** deer run away from you. Move slowly to get closer before they flee. Wolves attack you, but they avoid campfires. Skin dead animals (E) to get meat and hide. Raw meat makes you sick, so cook it at a campfire.
- **Crafting:** stone axe, stone pickaxe, spear, torch, campfire, bandage and fur coat.

## Project layout
```
src/
  main.js              game loop, interaction, combat, wiring
  noise.js             seeded RNG, simplex and tileable noise
  input.js             keyboard/mouse with pointer lock
  items.js             items, recipes, tool stats, inventory
  survival.js          survival stats
  ui.js                HUD, hotbar, crafting panel
  audio.js             procedural WebAudio sound effects and ambience
  world/
    terrain.js         island height field, splat-blended terrain shader
    textures.js        procedural canvas textures (ground, bark, leaves, water normals)
    environment.js     sky and clouds, sun and moon, fog, stars, water, day/night
    vegetation.js      instanced trees, rocks, bushes and pickups, plus a spatial grid
    grass.js           GPU grass that wraps around the camera
    campfire.js        placeable fires with particles and light
  entities/
    player.js          character controller and first/third-person camera
    character.js       procedural humanoid and first-person viewmodel
    animals.js         deer and wolf models and AI
    tools.js           held item meshes
```
