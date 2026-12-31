# Landfall

A 3D survival game that runs in the browser, built with [three.js](https://threejs.org/). Everything is generated in code: there are no image or model files. That covers the island, the textures, the trees, the animals, the characters and the sounds.

You can play in **first person** or **third person**. Press `V` to switch.

## Art direction

Landfall uses a stylized low-poly look, in the spirit of painterly exploration and survival games, and it matches the blocky survivor:

- **Shapes:** trees, bushes, rocks, the wreck and the lean-to are chunky flat-shaded solids. Each is painted with vertex colours, darker underneath and lit on top, and every tree or rock gets a slightly different shade.
- **Ground:** clean fields of colour (deep and dry greens, sand, warm grey rock, snow) with only a trace of texture.
- **Grass:** short tufts that take their colour from the ground beneath them.
- **Water:** coloured by its real depth, from clear turquoise over sand to deep blue offshore, with foam where it meets the shore.
- **Light and air:** warm light with cool shadows in the colour grade, and haze that sets distant hills and islands back in soft layers.

## Run it

```bash
npm install
npm run dev
```

Open the URL that Vite prints (usually http://localhost:5173). The title screen moves through four slow shots (the shore, the islands from above, the old camp and a high orbit), changing every four minutes, while you read the Controls and Field notes panels; click **Begin** to start. Esc pauses and brings the same screen back.

For a production build, run `npm run build`. The static site goes into `dist/`.

For a single playable file, run `npm run build:single`. It writes `standalone/index.html` with everything inlined, so you can open it straight from disk in a browser, with no server.

### URL options
| Option | Effect |
|---|---|
| `?quality=low` | Less grass, smaller shadow map, pixel ratio of 1. Use it on weaker GPUs. |
| `?time=0.9` | Sets the starting time of day (0–1; 0.25 = sunrise, 0.5 = noon, 0.75 = sunset). |
| `?weather=rain` | Sets the starting weather: `clear`, `cloudy`, `overcast`, `rain` or `storm`. |
| `?autoplay` | Skips the title screen and pointer lock. Used for automated testing. |
| `?touch=1` / `?touch=0` | Forces the on-screen touch controls on or off. By default they appear on phones and tablets. |
| `?quality=high` | On phones and tablets, which start on low quality, uses the full quality settings. |

## Controls
| Key | Action |
|---|---|
| WASD | Move |
| Shift | Sprint (uses stamina) |
| Space | Jump, or swim up |
| Mouse | Look |
| Left mouse | Hold to wind up a swing, release to strike (a full wind-up hits hardest); eat, drink or apply what you're holding |
| Right mouse | Guard: block bites, or brace a spear against a charging wolf. With a spear, stone or flake in hand, ready a throw; then left mouse throws it |
| E | Main interaction: drink, pick up (including items on the ground), pick berries, butcher animals, add wood to a fire, bring materials to a building site and build, sleep in a lean-to |
| F | Second interaction: light a fire, fill your waterskin, put meat on the fire or take it off, boil water |
| Z | Sleep / wake up |
| 1–8 / mouse wheel | Take a quick-slot item into your hands (press again to put it away) |
| H | Put away what you're holding |
| G | Drop what you're holding |
| Tab / I | Inventory and crafting (the world keeps running) |
| V | Switch between first and third person |
| M | Map |
| N | Mute |
| J | Journal |
| Esc | Pause |

### On phones and tablets
Landfall plays on touch screens, best held sideways. On a phone or tablet:

| Touch | Action |
|---|---|
| Left thumb, anywhere on the left side | Move (a stick appears where you touch); push it to the rim to sprint |
| Right thumb, anywhere else | Look |
| Strike | Hold to wind up, release to strike; drag from it to aim |
| Guard | Block, brace a spear or ready a throw |
| E / F | The two interactions, as on a keyboard |
| Jump | Jump, or swim up |
| Hotbar | Tap a slot to take that item in hand |
| Put away / Drop | Appear while you hold something |
| Bag, Map, Journal, View, Sleep, ❚❚ | Inventory and crafting, map, journal, camera, sleep, pause |

In the inventory, tap an item for its actions and drag it to move it; tap with a second finger while dragging to rotate it. Hints name the on-screen buttons instead of keys. Phones start on low quality to keep the frame rate up, and the game asks for full screen when you press **Begin**.

## Story

The coastal freighter *Calloway* goes down in a storm, far from any charted land. You wash up on the beach beside the wreck with nothing.

- **The wreck:** the ship's log is on the sand nearby, and a crate holds some rope.
- **Marlow's camp:** inland stands the camp of Elena Marlow, a botanist from the survey ship *Wren*, wrecked here years earlier. Her lean-to and fire ring still work, and her old knife lies nearby.
- **The cairns:** her journal pages are tucked under stacked-stone cairns that lead uphill. Each one holds a hard lesson about water, wolves or the cold.
- **The beacon:** her last page is at the old beacon ring on the summit. It takes 16 wood and a clear night. Light it after dark and keep it burning, and a passing boat will see it. You can keep exploring after the rescue.

Press J to read the pages you have found. The journal also shows what to do next.

## The islands

The main island is one of six. Five smaller islands lie across the water around it, each with its own shape and a chest washed up on its shore.

| Island | What it's like |
|---|---|
| **Low Cay** | Low and sandy. A long sand spit joins it to the main island; you can wade across, about waist deep at the deepest. |
| **Gull Rock** | A steep stack of rock with a tall peak. |
| **Pinewood Isle** | The largest, wooded and hilly. |
| **Seal Skerry** | Small and rocky. |
| **Driftwood Key** | Gentle and wooded. Its chest holds branches and rope, enough for repairs or another raft. |

The first time you land on one, its name appears and the log counts how many you have reached.

**Swimming** drains about 2.5 stamina a second, and you drown when stamina runs out, so you can swim roughly 100 m. Every island except Low Cay is farther out than that.

**The raft** gets you across. Build it like a lean-to: choose Build, lay it out at the water's edge facing open water, bring 14 branches and 6 cordage, and work it with an axe (about 4 hours of game time). Then:
- **[E]** boards the raft (also from the water) and steps off onto the nearest dry footing, or into the sea if there is none.
- **[W]/[S]** paddle forward (about 3 m/s) or back slowly, and **[A]/[D]** steer.
- Paddling slowly draws stamina. An exhausted paddler barely makes way, but you can rest on board.
- The raft keeps you dry, but not from rain.
- It scrapes to a stop when it runs onto a beach, and can always be pushed off back toward deeper water.

## Fishing, rabbits and the map

- **Spear fishing:** small fish shoal in the shallows. Wade in slowly with a spear and stab or throw it at one. Still fish are easiest; splashing about or a miss scares them off. Raw fish spoils fast, so cook it on the spit (it cooks with meat, up to four pieces at once).
- **Rabbits:** quick, skittish and small. They bolt from much closer than deer, so a thrown spear or stone is the usual way to get one. A rabbit gives one portion of meat and no hide, and butchers in a few minutes.
- **The map (M):** a parchment map that fills in as you explore. You see farther from high ground, so climbing a hill reveals a wide area. It marks the wreck, Marlow's camp, the beacon, the cairns, unlooted chests you have seen, and your own fires, shelters and rafts. Explored land is saved with your game.
- **New feats:** Quick Hands (spear a fish), Snap Shot (kill a rabbit), Island Hopper (set foot on every outer island) and Cartographer (explore 70% of the main island).

## Weather
- **Seven kinds of weather:** clear, cloudy, windy, fog, overcast, rain and thunderstorms. Mist forms most often around dawn.
- **Reading the sky:** an hour or two before a change, a message tells you what is coming ("Clouds are thickening from the west").
- **Wind:** it comes in gusts and lulls. Trees and grass bend with it, it blows rain and snow sideways, and it pushes thrown spears and arrows off line.
- **Wet ground:** rain soaks the ground, which goes dark with a dull sheen and dries over several hours in sun and wind.
- **Snow:** rain turns to sleet near freezing and snow below it. Snow falls on the peaks in storms, creeps down the mountain on cold stormy nights and melts back in the warmth. It soaks you more slowly than rain.
- **Fog:** thick fog cuts visibility to tens of metres and hides you from animals, so you can get closer before they notice you.
- **Thunderstorms:** lightning lights up the landscape and can split trees. Thunder arrives later the farther away the strike was (about 3 seconds per kilometre). On bare high ground the lightning seeks you out, and a direct hit can kill you.
- **Rainbows:** one can appear opposite a low sun when the rain stops.

## Hunting, trapping and camp
- **Bow and arrows:** craft a hunting bow (wood and cordage, needs a blade) and arrows in threes (wood, fibre and a flake, by a fire). Hold right mouse to draw, click left to loose. A full draw flies flat and hits hard; arrows sometimes break, otherwise you pick them up where they land.
- **Snares:** build one at least 12 m from your fires and shelters. Snares only catch while you are away, most often at dawn and dusk. Check them often: a catch left too long spoils.
- **Wild boar:** they ignore you at a distance but charge if you crowd them or hurt them. A boar bite can sprain your ankle.
- **Foraging:** yarrow (stops bleeding) in open ground, mint (settles the stomach) near the shore, and mushrooms in the forest. Chanterelles are good food; red caps are poisonous.
- **Drying rack:** hang raw meat or fish to make jerky and dried fish that keep for weeks. It takes about 12 hours, faster beside a fire; rain sets it back.
- **Storage chest:** a 6 x 5 grid that stays where you build it. Its contents do not count toward your carried weight.

## Events, ruins and a growing camp
- **Tutorial:** a lesson card at the top of the screen walks you through the first steps with the keys to press, and ticks itself off as you do each thing: looking, walking, gathering, crafting your first tools, felling a tree, building and lighting a fire, and finding the old camp. A gold marker shows where to go, with the distance, and the recipe you need is lit up in the crafting list. Switch it off with **Tutorial** on the title or pause menu; your choice is remembered.
- **Easier to find things:** sticks, stones and herbs lie in small bare patches of grass, and a faint glint pulses over the loose things nearest to you. The planks and the broken spar on the landing beach are driftwood you can take for branches.
- **A quieter screen at first:** the daily tasks wait until you've done your first few steps, and the quick-slot row stays hidden until something is in it.
- **Less busywork:** walking over a loose stick or stone picks it up if it fits. Holding E keeps gathering, picking berries or drinking. Branches and stones stack 6 to a slot, a drink restores more, and you walk a little faster.
- **A quicker opening:** a new game starts mid-morning. The opening lines can be skipped with a click, and moving cuts the wake-up short. You come to lying on your side in the sand, looking along the beach at the wreck.
- **Music:** a quiet generated score (soft chords and plucked notes) plays on the title screen and through the opening, fades out over your first minute ashore, and returns on the pause menu. Sound starts with your first click or key press.
- **A gentler start:** for your first day, hunger, thirst, tiredness and cold build up at about half the usual rate, easing to the full rate by the middle of day 3. The first time you make anything that can fail, it doesn't, and fires light more readily.
- **The pack:** from the second night on, a wolf pack may hunt you. Howls give you about 25 seconds of warning, then three wolves close in. They will not step into firelight or through a cabin's walls: they circle at the edge of the light until dawn. Kill all three for the Pack Breaker feat.
- **Passing ships:** some days a ship crosses the sea off the landing beach. Keep a fire burning near the shore while she passes and she drops a supply barrel that drifts in beside your fire, with salvaged iron, food, bandages and sometimes a knife.
- **Ruins:** five places to find on the main island: the wreck of Marlow's ship the Wren, an old watchtower on the ridge, a trapper's hut, a ring of standing stones and a boat graveyard. Each is marked on the map once you've seen it and holds a find worth the walk, including salvaged iron.
- **Workbench and iron:** build a workbench, then with salvaged iron and a fire beside it forge an iron knife, axe or pickaxe. Iron tools work about twice as fast as stone and last about three times as long, and count as their stone versions for every recipe.
- **Log cabin:** a long build (30 branches, 8 stone, 8 cordage, 2 iron and an axe). Inside it's much warmer than a lean-to, you sleep better, and wolves can't reach you.

## Difficulty and first steps
- **HUD style:** choose Field journal (parchment and ink), Angular plates (clipped dark plates with numbers) or Clean from the title or pause menu.

- **Difficulty** is chosen on the title or pause menu and can be changed at any time:
  - **Relaxed:** hunger, thirst, tiredness and cold run at 60%. Wolf bites hurt less, crafts fail less often and fewer wolves come at night.
  - **Realistic:** the game as designed.
  - **Harsh:** everything presses harder.
- **First steps:** a goal in the top-left corner walks you through the basics, one at a time: branches, stones, fibre, a flake, cordage, an axe, felling a tree, a fire ring, lighting it, and finding the old camp. After that the corner shows the story's current objective.
- **Crafting skill** has ranks, from Novice to Master, announced as you improve.
- **Feedback:** felled trees topple away from you and land with a thud. Gathered materials pop up beside the crosshair, and chopping, mining and bites jolt the camera a little.

## Saving

- The game saves itself every 90 seconds while you play, when you pause, when you wake from sleep and when you close or leave the tab.
- **Save game** on the pause menu (Esc) saves on demand.
- With a save, the title screen offers **Continue** and shows the day and time it was saved. **New game** asks for a second click before it erases the save.
- After dying you can respawn on the shore as usual, or choose **Load last save**.
- Everything is kept: the survivor's health, conditions, skill and inventory (with pack contents and quick slots), the time and weather, fires and their fuel, food on the spit, shelters, building sites, items on the ground, felled trees and picked bushes, animals and carcasses, and the story so far.
- Saves live in the browser's local storage, one save per browser. Clearing site data deletes it.

## Records, feats and daily tasks
- **Daily tasks.** Each dawn sets three small tasks (gather branches, craft, fell trees, cook, walk the island…), shown top-left and in the journal. Each one finished gives a little crafting skill; finish all three for a bonus and to grow your **daily streak**.
- **Dawn.** Every night you live through ends with a "Day N" banner that counts the nights of this life against your best.
- **Feats.** 37 milestones, from knapping your first flake to being rescued. Open them from the journal (J). They are kept across deaths and new games.
- **Records.** Longest life (in nights), most kills in one life, best task streak and rescues are kept in their own browser storage key (`landfall-records`), so erasing the save doesn't wipe them. The death screen shows how close you came.
- **Keepsakes.** Feats unlock things every new life starts with: a sharp flake at 3 feats, then 3 cordage (6), a bow drill (10), a waterskin (14), a stone knife (18), bandages and jerky (23) and a stone axe (29). The death screen, the title menu and the feats page say how many feats until the next one.
- **Feat progress.** Feats that count up (nights in one life, trees felled, bites blocked, flotsam searched, task streak) show a progress bar on the feats page.
- **Flotsam.** Each dawn the tide leaves a bundle on a random beach of the main island. It glows with a shaft of light, is marked on the map, and holds a random haul: a driftwood bundle (common), a lashed bundle (uncommon), a sea chest (rare) or a sealed ship's tin (very rare). A live task streak improves the odds. Up to four can wait on the shore, and "search the flotsam" can turn up as a daily task.

## Game feel
Hits land with a short hit-stop, camera shake and an FOV punch; chopping throws wood chips, picks strike sparks, blows draw blood, felled trees shower leaves. A ring around the crosshair fills while you wind up and ticks when the swing is fully charged. Quick pickups stack ("+5 Branches") and climb in pitch, and your heartbeat sounds when you're badly hurt. Tunables are in `JUICE` in `src/juice.js`.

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

## Combat and hunting
- **Swings.** Hold the left mouse button to wind up, then release to strike. A tap is a weak, quick blow and a full wind-up does about 2.5× the damage. Heavier weapons wind up and recover more slowly and use more stamina. Holding a raised weapon tires you. When you're exhausted, freezing or sleep-deprived you hit weaker.
- **Hit zones.** Animals have a head, a body and legs.
  - Head hits do 2.2× damage, and blunt blows there stun.
  - Leg wounds cripple, so the animal limps and can't run fast.
  - Cuts and stabs from blades, spears or a pickaxe make the animal bleed.
- **Wounded animals.** A bleeding animal runs off, slows down and leaves a blood trail you can follow. It may collapse later from its wounds. A badly hurt wolf gives up and slinks away.
- **Wolves telegraph their attacks.** A wolf crouches (with a growl) before it lunges. You can step out of reach or guard (right mouse) facing it.
  - A block with a tool cuts the bite to a quarter. Bare arms only halve it.
  - Each block costs stamina, and with none left the wolf breaks through.
  - A wolf that lunges onto a braced spear impales itself.
  - Bites from behind hurt more.
- **Throwing.** Hold the right mouse button with a spear, stone or flake in your hands, then click the left button to throw. Thrown items fly in a real arc, so aim above distant targets. They land where they hit, and you have to go and pick them up.
- **Butchering** is a timed job that needs a blade: about 30 minutes with a knife, 45 with a flake and over an hour with an axe or spear. A knife gets more meat. A body cut up by many blows loses some of its hide. Carcasses go off after about 10 hours (the meat spoils) and rot away after about a day.

## Inventory
Space is limited as well as weight, so you have to choose what to carry.

- **Grids.** Every item has a size (a stone is 1×1, branches 1×2, an axe 1×3, a hide 2×2, a spear 1×6) and has to fit in a grid. You start with only 4×2 pockets.
- **Equipment.** You have four slots:
  - **Head** holds a hat. The straw hat is the default: you start in one, keep it when you die, and get a new one on respawn if you lost it. It sheds a little rain; a fur cap from cured hide keeps your head warm. Wearing one hat puts the other where the new one came from.
  - **Hands** hold one item of any size. A spear, a bedroll or a hide you can't fit anywhere else you carry in your hands, and then you can't use a tool.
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
- **Building.** Fire rings and lean-tos are built where they will stand.
  1. Choose Build in the crafting list.
  2. Pick a spot: the preview turns red on slopes, in water or too close to other things.
  3. Bring the materials to the site and press E to add them. Anything on the ground nearby counts too.
  4. Do the work (E). A lean-to needs an axe.
- **Fire.** A new fire ring is laid but not lit, and adding wood never lights a fire. Light it (F) with a **bow drill** and a bit of plant fibre as tinder, or from a burning torch. The bow drill can fail: rain, wind, wet clothes, cold hands and low skill all make the ember less likely to catch. Shelter from a lean-to helps. Torches are lit from a fire when you make them.
- **Repair and salvage.** Repair hafted tools with cordage. Each repair lowers the most the tool can be restored to, so it wears out for good eventually. You can take crafted items apart to get back about half the materials. Spent edges and worn stone heads are lost.

## Project layout
```
src/
  main.js              game loop, interaction, combat, sleep, wiring
  save.js              save games: serialize the game state to local storage and back
  goals.js             the first-steps goal chain
  world/grade.js       final colour grade: tone mapping, time-of-day tint, contrast, vignette
  world/titlescene.js  title screen set dressing: gulls and drifting motes
  juice.js             camera shake, hit-stop, FOV kicks and particle bursts
  chronicle.js         records, feats, keepsakes and daily tasks with a streak
  noise.js             seeded RNG, simplex and tileable noise
  input.js             keyboard/mouse with pointer lock
  items.js             items, recipes, tool stats, grid containers and inventory (instances, stacks, equipment)
  survival.js          physiology: body temperature, wetness, metabolism, rest, conditions
  ui.js                HUD, conditions, quick slots, drag-and-drop inventory and crafting panel
  audio.js             procedural WebAudio sound effects and ambience
  world/
    ground.js          items lying on the ground (dropped, overflow, death stash)
    terrain.js         archipelago height field (main island, outer islands, sand spit), terrain shader
    textures.js        procedural canvas textures (ground, bark, leaves, water normals)
    environment.js     sky and clouds, sun and moon, fog, stars, water, day/night
    weather.js         weather states, air temperature, rain particles
    vegetation.js      instanced trees, rocks, bushes and pickups, plus a spatial grid
    grass.js           GPU grass that wraps around the camera
    campfire.js        fires with fuel, cooking, boiling, particles and light
    shelter.js         lean-to shelter
    camp.js            snares, drying racks and storage chests
    lore.js            the wreck, Marlow's camp, cairns, journal pages and the summit beacon
    islets.js          the outer islands' names, washed-up chests and first-landing notes
    flotsam.js         the bundle the tide leaves on the shore each dawn, and its loot table
    raft.js            the log raft: model, floating, paddling and running aground
  entities/
    player.js          character controller and first/third-person camera
    character.js       blocky character (box limbs, rounded head) and first-person arm
    animals.js         deer and wolf models and AI
    tools.js           held item meshes
```

## The long way home: Pell's boat
A second ending, harder than the beacon. Up the landing beach lies a keel
that Pell, Marlow's shipmate, laid before he was lost. His plan is the
journal page beside it.
- **Parts:** one in each outer island's chest, under the supplies: the
  compass (Low Cay), sea chart (Gull Rock), pitch (Pinewood Isle),
  sailcloth (Seal Skerry) and oars (Driftwood Key). Chests opened in older
  saves still give up their part.
- **Stages:** lay the keel, rib and plank the hull, step the mast and rig
  the sail, then provision her with 4 dried food and 6 portions of boiled
  water. Bring the materials to the boat and press E to add them and work.
- **Launch:** in daylight, out of rain and strong wind. The objective box,
  journal and map track your progress.

## Credits
All third-party art and sound is CC0 (public domain), with the licence
text in `src/assets/CC0-1.0.txt`.
- **Models:** by Quaternius (quaternius.com):
  - the Adventurer character, the deer, stag and wolf, and the chest, as
    packaged in the npm package `@netforge/asset-library-files`;
  - the boulders, bush, stones, fern and mushrooms from the Stylized Nature
    MegaKit, and the compass from the LowPoly Survival Pack, both from
    opengameart.org. Textures were shrunk to 512 px and stored as WebP.
  - the wood grain on timber, logs and planks (`src/assets/textures/wood_grain.webp`)
    is the MegaKit's dead-tree bark, shrunk and evened out in tone.
- **Sounds:** recordings from the CC0 collections in the npm package
  `game-sound-effects` (Kenney and other CC0 sources). Which file each
  sound came from is listed in `src/assets/sounds/SOURCES.txt`.
