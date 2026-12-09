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
| `?weather=rain` | Sets the starting weather: `clear`, `cloudy`, `overcast`, `rain` or `storm`. |
| `?autoplay` | Skips the menu and pointer lock. Used for automated testing. |

## Controls
| Key | Action |
|---|---|
| WASD | Move |
| Shift | Sprint (uses stamina) |
| Space | Jump, or swim up |
| Mouse | Look |
| Left click | Attack, chop or mine; eat, drink or apply the selected item; place a kit |
| E | Main interaction: drink, pick up, pick berries, skin animals, add wood to a fire, sleep in a lean-to |
| F | Second interaction: fill your waterskin, put meat on the fire or take it off, boil water |
| Z | Sleep / wake up |
| 1–8 / mouse wheel | Select a hotbar slot |
| Tab / I | Inventory (use, drop, assign to hotbar) and crafting |
| V | Switch between first and third person |
| M | Mute |
| Esc | Pause |

## Survival mechanics
The game aims for realistic survival rather than an arcade health bar.

- **Body temperature (°C).** Your core temperature responds to a "feels-like" temperature. That is built from the air temperature (which follows the time of day, the weather and your altitude), wind chill, how wet you are, your clothing, nearby fires, a held torch and shelter. Below 35 °C you have hypothermia: you're slower and your stamina is capped. Below 33 °C you start dying.
- **Wetness.** Rain soaks you, though less under trees and not at all under a lean-to. Swimming soaks you completely. Wet clothes make you lose heat much faster. You dry off in the sun, and fastest by a fire.
- **Weather.** The weather moves between clear, cloudy, overcast, rain and storm. It changes the temperature, wind, visibility and light, and rain shortens how long a fire lasts.
- **Hunger, thirst and rest.** These drain at rates that depend on what you're doing. Sprinting and swimming burn calories and water, shivering burns calories, and sitting by a hot fire makes you sweat. Fatigue lowers your maximum stamina. Sleep with `Z` and time runs about 40× faster. Sleeping on the ground restores little rest; a bedroll or lean-to restores much more. You can't sleep while you're freezing, bleeding badly or being hunted. Without a fire nearby, wolves may find you at night. If you go too long without rest, you collapse.
- **Injuries and illness.**
  - Wolf bites can make you bleed until you apply a bandage (minor bleeding slowly clots on its own).
  - Bad landings can sprain your ankle: you limp, and you can't sprint or jump. A splint makes it heal 3× faster.
  - Raw or spoiled meat can give you food poisoning: you vomit, and lose food, water and stamina.
  - Untreated lake water can give you dysentery, which drains water quickly. Boil your water.
- **Food spoils.** Raw meat spoils in under a day. Cooked meat keeps for about three days, and berries rot after two. Hotbar dots show how fresh your food is.
- **Fire.** A fire starts with about 2 hours of fuel. Add wood to keep it going; rain burns fuel faster unless the fire is next to a lean-to. To relight a dead fire you need fibre for tinder. Cooking takes time, and meat left on the spit too long burns.
- **Tools.** You can't fell trees or break rock with your bare hands. Start with fallen sticks, loose stones and bush fibre, then craft an axe or pickaxe. Tools wear out and break, and torches burn down. You need a blade to skin an animal.
- **Weight.** You can carry 25 kg comfortably. Over that you move slower and tire faster, and well over it you can't sprint or jump. Drop items from the inventory.

## Project layout
```
src/
  main.js              game loop, interaction, combat, sleep, wiring
  noise.js             seeded RNG, simplex and tileable noise
  input.js             keyboard/mouse with pointer lock
  items.js             items, recipes, tool stats, inventory (weight, spoilage, durability)
  survival.js          physiology: body temperature, wetness, metabolism, rest, conditions
  ui.js                HUD, conditions, hotbar, inventory and crafting panel
  audio.js             procedural WebAudio sound effects and ambience
  world/
    terrain.js         island height field, splat-blended terrain shader
    textures.js        procedural canvas textures (ground, bark, leaves, water normals)
    environment.js     sky and clouds, sun and moon, fog, stars, water, day/night
    weather.js         weather states, air temperature, rain particles
    vegetation.js      instanced trees, rocks, bushes and pickups, plus a spatial grid
    grass.js           GPU grass that wraps around the camera
    campfire.js        fires with fuel, cooking, boiling, particles and light
    shelter.js         lean-to shelter
  entities/
    player.js          character controller and first/third-person camera
    character.js       procedural humanoid and first-person viewmodel
    animals.js         deer and wolf models and AI
    tools.js           held item meshes
```
