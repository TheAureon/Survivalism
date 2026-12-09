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
| Left click | Attack, chop or mine with the tool in your hands; eat, drink or apply what you're holding; place a kit |
| E | Main interaction: drink, pick up (including items on the ground), pick berries, skin animals, add wood to a fire, sleep in a lean-to |
| F | Second interaction: fill your waterskin, put meat on the fire or take it off, boil water |
| Z | Sleep / wake up |
| 1–8 / mouse wheel | Take a quick-slot item into your hands (press again to put it away) |
| H | Put away what you're holding |
| G | Drop what you're holding |
| Tab / I | Inventory and crafting (the world keeps running) |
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
- **Food spoils.** Raw meat spoils in under a day. Cooked meat keeps for about three days, and berries rot after two. Coloured dots on items show how fresh your food is.
- **Fire.** A fire starts with about 2 hours of fuel. Add wood to keep it going; rain burns fuel faster unless the fire is next to a lean-to. To relight a dead fire you need fibre for tinder. Cooking takes time, and meat left on the spit too long burns.
- **Tools.** You can't fell trees or break rock with your bare hands. Start with fallen sticks, loose stones and bush fibre. Knap a sharp flake, then make a knife, an axe or a pickaxe (see Crafting). Tools wear out and break, and torches burn down. You need a blade to skin an animal, and a blade cuts twice as much fibre from a bush.
- **Weight.** You can carry 25 kg comfortably. Over that you move slower and tire faster, and well over it you can't sprint or jump.

## Inventory
Space is limited as well as weight, so you have to choose what to carry.

- **Grids.** Every item has a size (a stone is 1×1, branches 1×2, an axe 1×3, a hide 2×2, a spear 1×6) and has to fit in a grid. You start with only 4×2 pockets.
- **Equipment.** You have three slots:
  - **Hands** hold one item of any size. A spear, a lean-to kit or a hide you can't fit anywhere else you carry in your hands, and then you can't use a tool.
  - **Back** holds a woven pack (5×4 storage) or a hide backpack (6×6).
  - **Body** holds the fur coat. It's only warm while you wear it, and it adds 4×2 pockets.
- **Stacks and instances.** Stacks are small and realistic (3 branches, 3 stones, 15 handfuls of fibre, 1 piece of meat). Every item has its own condition and freshness, and each waterskin knows how much water it holds and whether that water was boiled.
- **Moving items.** In the inventory (Tab), drag items between grids and slots and press **R** while dragging to rotate them. Drop an item onto a stack of the same thing to merge them. Drag an item outside the panel to put it on the ground. Click an item for its details and actions (eat, hold, wear, split, drop). Double-click to hold or wear it.
- **Quick slots.** Hover an item and press 1–8, or drag it onto a quick slot. In play, 1–8 take that item into your hands. Getting something out takes time: a pocket is quick, a backpack takes over a second.
- **The ground.** Anything that doesn't fit falls at your feet, and dropped items stay where they land. Look at them and press E to pick them up, or drag them in from the "On the ground" list. Crafting can use materials piled on the ground nearby, so build a stockpile at camp.
- **Death.** When you die, everything you carried is left where you fell. Go back and get it.

## Crafting
Crafting works from real materials and tools, and it takes time.

- **Materials chain.**
  - Twist 3 fibre into **cordage**, which lashes most things together.
  - Knap a stone into a **sharp flake**. It's a crude blade that breaks quickly, and the stone often shatters.
  - Haft a flake into a **stone knife**, the best cutting tool.
  - Animals give **raw hide**, which rots in about a day and a half. Scrape it and dry it by a fire to make **cured hide**. You need cured hide for packs, the coat, waterskins and the bedroll.
- **Tools and places.** Recipes list what they need:
  - a blade you're carrying (knife, flake, axe or spear);
  - an axe to cut poles for a lean-to;
  - a lit fire next to you to cure hide or harden a spear.

  You can't work in the dark unless you're by a fire or holding a torch. Tools wear down as you use them.
- **Time.** Recipes take game time, from 5 minutes for a torch to 4 hours for the fur coat. While you work, time runs 12× faster, so you get hungry, thirsty and cold, fires burn down and food spoils. Moving, being attacked or losing your light stops the work.
- **Failure.** Knapping and shaping stone heads can fail and waste the stone. The failure chance is shown on each recipe.
- **Skill.** Every craft adds experience. More skill means less failure, faster work and better tools. Crude tools start at lower condition and wear out sooner; fine work lasts longer. You keep your skill when you die. Cold hands and exhaustion slow you down, and cold also makes failure more likely.
- **Repair and salvage.** Repair hafted tools with cordage. Each repair lowers the most the tool can be restored to, so it wears out for good eventually. You can take crafted items apart to get back about half the materials. Spent edges and worn stone heads are lost.

## Project layout
```
src/
  main.js              game loop, interaction, combat, sleep, wiring
  noise.js             seeded RNG, simplex and tileable noise
  input.js             keyboard/mouse with pointer lock
  items.js             items, recipes, tool stats, grid containers and inventory (instances, stacks, equipment)
  survival.js          physiology: body temperature, wetness, metabolism, rest, conditions
  ui.js                HUD, conditions, quick slots, drag-and-drop inventory and crafting panel
  audio.js             procedural WebAudio sound effects and ambience
  world/
    ground.js          items lying on the ground (dropped, overflow, death stash)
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
