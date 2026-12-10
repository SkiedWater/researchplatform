/** Imposter word bank. Each entry is "Word:clue". The clue is a nudge for the imposter, never the answer. */
const RAW: Record<string, string> = {
  Food: `Pizza:Slice, Sushi:Roll, Burger:Patty, Tacos:Shell, Pancakes:Stack, Ramen:Broth, Croissant:Flaky, Lasagna:Layers,
Spaghetti:Twirl, Fried chicken:Bucket, Hot dog:Stand, Burrito:Wrap, Dumplings:Steam, Popcorn:Cinema, Ice cream:Scoop, Donut:Glaze,
Waffles:Grid, Salad:Bowl, Steak:Grill, Curry:Spice, Pad thai:Peanut, Kebab:Skewer, Cheesecake:Crust, Brownie:Fudge,
Nachos:Melt, French fries:Salt, Omelette:Fold, Mac and cheese:Elbow, Fish and chips:Vinegar, Paella:Pan, Bagel:Hole,
Pretzel:Knot, Cereal:Spoon, Grilled cheese:Toasty, Pho:Herbs, Biryani:Rice, Churros:Cinnamon, Avocado toast:Brunch, Chicken nuggets:Dip, Tiramisu:Coffee`,
  Drinks: `Coffee:Morning, Bubble tea:Pearls, Lemonade:Stand, Hot chocolate:Marshmallow, Orange juice:Pulp, Milkshake:Straw, Smoothie:Blender,
Energy drink:Can, Green tea:Leaf, Coconut water:Tropical, Iced tea:Glass, Sparkling water:Bubbles, Root beer:Float, Matcha:Whisk,
Espresso:Shot, Chai:Spiced, Slushie:Brain freeze, Kombucha:Fizz, Apple juice:Box, Protein shake:Gym, Eggnog:Holiday, Chocolate milk:Carton`,
  "Everyday stuff": `Umbrella:Rain, Toothbrush:Bristles, Backpack:Straps, Pillow:Soft, Mirror:Reflection, Key:Lock, Wallet:Cards, Candle:Wick,
Scissors:Blades, Stapler:Paper, Sunglasses:Shade, Alarm clock:Snooze, Towel:Dry, Bicycle:Pedal, Ladder:Climb, Hammer:Nail,
Broom:Sweep, Mug:Handle, Fork:Prongs, Lamp:Shade, Blanket:Cozy, Shampoo:Lather, Trash can:Lid, Remote control:Couch,
Notebook:Pages, Pencil:Eraser, Shopping cart:Wheels, Doorbell:Ring, Hairdryer:Hot air, Fridge:Cold, Microwave:Beep, Vacuum:Suction,
Sticky note:Yellow, Paperclip:Bend, Rubber duck:Bath, Suitcase:Travel, Tape:Roll, Lighter:Spark, Clock:Hands, Coin:Flip`,
  Electronics: `Smartphone:Screen, Laptop:Fold, Headphones:Ears, Smartwatch:Wrist, Game console:Controller, Drone:Propeller, Camera:Lens,
Tablet:Stylus, Smart speaker:Voice, VR headset:Immersive, Keyboard:Keys, Mouse:Click, Monitor:Display, Printer:Ink,
Power bank:Charge, Earbuds:Case, Router:Signal, Television:Channel, Electric scooter:Ride, Calculator:Numbers, Webcam:Call,
Microphone:Voice, Projector:Wall, E-reader:Pages, USB stick:Plug, Robot vacuum:Floor, Graphics card:Fans, Ring light:Glow, Dashcam:Road, Hard drive:Storage`,
  Clothing: `Hoodie:Hood, Sneakers:Laces, Jeans:Denim, Beanie:Winter, Scarf:Neck, Leather jacket:Biker, Flip flops:Beach, Tuxedo:Formal,
Pajamas:Bedtime, Raincoat:Waterproof, Crop top:Short, Cargo pants:Pockets, Baseball cap:Brim, Socks:Pair, Bow tie:Knot,
Swimsuit:Pool, Trench coat:Detective, Kilt:Scotland, Overalls:Straps, Tracksuit:Zip, Boots:Ankle, High heels:Tall,
Gloves:Fingers, Bucket hat:Festival, Puffer jacket:Warm, Wedding dress:Veil, Sweater vest:Layer, Belt:Buckle, Bandana:Pattern, Jersey:Number`,
  "Video games": `Minecraft:Blocks, Fortnite:Battle bus, Mario Kart:Shells, Tetris:Lines, Pokemon:Collect, GTA V:Heist, Call of Duty:Loadout,
The Legend of Zelda:Triforce, Among Us:Vent, Roblox:Obby, FIFA:Ultimate Team, Rocket League:Boost, Pac-Man:Ghosts,
Animal Crossing:Island, The Sims:Plumbob, Overwatch:Heroes, League of Legends:Lanes, Valorant:Agents, Elden Ring:Bonfire,
Red Dead Redemption:Outlaw, Halo:Spartan, Street Fighter:Combo, Super Smash Bros:Knockback, Candy Crush:Match three, Angry Birds:Slingshot,
Fall Guys:Bean, Apex Legends:Ring, Clash Royale:Elixir, Sonic:Rings, Portal:Cake, Stardew Valley:Farm, Hollow Knight:Bug, Geometry Dash:Jump`,
  Anime: `Naruto:Ramen, One Piece:Treasure, Dragon Ball:Wishes, Attack on Titan:Walls, Death Note:Notebook, Demon Slayer:Breathing,
Jujutsu Kaisen:Curse, My Hero Academia:Quirk, Pokemon anime:Journey, Spirited Away:Bathhouse, Sailor Moon:Tiara, Fullmetal Alchemist:Exchange,
One Punch Man:Bald, Hunter x Hunter:Exam, Chainsaw Man:Devil, Spy x Family:Secret, Tokyo Ghoul:Mask, Bleach:Soul, Haikyuu:Volleyball,
Solo Leveling:Dungeon, Blue Lock:Ego, Cowboy Bebop:Bounty, Neon Genesis Evangelion:Pilot, My Neighbor Totoro:Forest, Jojo's Bizarre Adventure:Pose,
Mob Psycho 100:Percent, Black Clover:Grimoire, Dr. Stone:Science, Your Name:Comet, Frieren:Elf`,
  Athletes: `Lionel Messi:Argentina, Cristiano Ronaldo:Siu, LeBron James:King, Serena Williams:Racket, Usain Bolt:Lightning, Michael Jordan:Bulls,
Tom Brady:Rings, Kylian Mbappe:Speed, Stephen Curry:Three, Simone Biles:Flip, Roger Federer:Grass, Rafael Nadal:Clay,
Lewis Hamilton:Grid, Max Verstappen:Orange, Erling Haaland:Robot, Neymar:Brazil, Virat Kohli:Bat, Muhammad Ali:Butterfly,
Mike Tyson:Punch, Conor McGregor:Octagon, Tiger Woods:Green, Michael Phelps:Pool, Kobe Bryant:Mamba, Shaquille O'Neal:Big,
Novak Djokovic:Serbia, Lamine Yamal:Teen, Mohamed Salah:Egypt, Victor Wembanyama:Tall, Patrick Mahomes:Arm, Shohei Ohtani:Two-way,
Zinedine Zidane:Headbutt, Pele:Legend, Ronaldinho:Smile, Wayne Gretzky:Ice, Caitlin Clark:Logo`,
  Celebrities: `Taylor Swift:Eras, Beyonce:Queen, Drake:Toronto, Kanye West:Yeezy, Rihanna:Fenty, Elon Musk:Rockets, Kim Kardashian:Reality,
Dwayne Johnson:Rock, Zendaya:Spider, Billie Eilish:Whisper, Ed Sheeran:Guitar, Bad Bunny:Puerto Rico, Ariana Grande:Ponytail,
Justin Bieber:Baby, MrBeast:Challenge, Kendrick Lamar:Pulitzer, Lady Gaga:Monster, Keanu Reeves:Wholesome, Tom Holland:Webs,
Snoop Dogg:Chill, Oprah Winfrey:Talk, Gordon Ramsay:Kitchen, Will Smith:Fresh, Leonardo DiCaprio:Oscar, Ryan Reynolds:Sarcasm,
Selena Gomez:Rare, Travis Scott:Cactus, Dua Lipa:Levitating, The Weeknd:Blinding, Shakira:Hips, Bruno Mars:Funk, Ishowspeed:Bark`,
  Concepts: `Time:Clock, Love:Heart, Gravity:Fall, Freedom:Fly, Luck:Clover, Democracy:Vote, Nostalgia:Memory, Karma:Return,
Friendship:Bond, Fear:Dark, Silence:Quiet, Dreams:Sleep, Infinity:Endless, Chaos:Mess, Justice:Scale, Trust:Fall,
Jealousy:Green, Boredom:Yawn, Success:Top, Procrastination:Later, Gossip:Whisper, Revenge:Cold, Fame:Spotlight, Money:Paper,
Peace:Dove, Courage:Lion, Hope:Light, Rizz:Charm, Aura:Vibes, Déjà vu:Again`,
  Animals: `Elephant:Trunk, Penguin:Waddle, Giraffe:Neck, Shark:Fin, Kangaroo:Pouch, Owl:Night, Octopus:Ink, Panda:Bamboo,
Lion:Mane, Dolphin:Click, Sloth:Slow, Flamingo:Pink, Chameleon:Blend, Bat:Echo, Snake:Hiss, Crocodile:Jaws, Peacock:Feathers,
Bee:Hive, Camel:Hump, Koala:Eucalyptus, Wolf:Pack, Turtle:Shell, Parrot:Repeat, Horse:Gallop, Cat:Whiskers, Dog:Fetch,
Hamster:Wheel, Frog:Croak, Zebra:Stripes, Gorilla:Silverback, Jellyfish:Sting, Hedgehog:Spikes, Capybara:Chill`,
  Places: `Beach:Sand, Airport:Gate, Hospital:Ward, School:Bell, Library:Shhh, Casino:Chips, Gym:Reps, Museum:Exhibit, Zoo:Cages,
Space station:Orbit, Desert:Dune, Jungle:Vines, Theme park:Rollercoaster, Movie theater:Popcorn, Supermarket:Aisle, Prison:Bars,
Volcano:Lava, Igloo:Ice, Castle:Moat, Submarine:Periscope, Haunted house:Ghost, Farm:Barn, Stadium:Crowd, Train station:Platform,
Bowling alley:Pins, Hotel:Check-in, Restaurant:Menu, Nightclub:Bouncer, Mall:Escalator, Mount Everest:Summit, Paris:Tower,
New York:Taxi, Tokyo:Neon, Las Vegas:Strip, Egypt:Pyramid, Antarctica:Ice`,
  "Movies & TV": `Titanic:Iceberg, Harry Potter:Wand, Star Wars:Force, The Lion King:Pride, Frozen:Let it go, Avengers:Assemble,
Jurassic Park:Dinosaur, Shrek:Swamp, Toy Story:Cowboy, Finding Nemo:Reef, The Matrix:Pill, Stranger Things:Upside, Breaking Bad:Chemistry,
Friends:Couch, The Office:Paper, Squid Game:Track suit, Game of Thrones:Throne, Spider-Man:Webs, Batman:Gotham, Barbie:Pink,
Oppenheimer:Bomb, Inception:Dream, The Simpsons:Yellow, SpongeBob:Pineapple, Wednesday:Snap, Home Alone:Trap, Interstellar:Wormhole,
Minions:Banana, Cars:Race, Up:Balloons, Joker:Stairs, Top Gun:Jet, Pirates of the Caribbean:Compass, Peaky Blinders:Cap`,
  Jobs: `Doctor:Stethoscope, Teacher:Chalk, Firefighter:Hose, Pilot:Cockpit, Chef:Apron, Police officer:Badge, Astronaut:Helmet,
Dentist:Drill, Lawyer:Court, Farmer:Tractor, Plumber:Pipe, Electrician:Wire, Barber:Fade, Mechanic:Wrench, Magician:Hat,
Lifeguard:Whistle, Detective:Clue, Painter:Brush, DJ:Decks, Photographer:Shutter, Streamer:Chat, Archaeologist:Dig, Clown:Nose,
Surgeon:Scalpel, Waiter:Tray, Librarian:Shelf, Mail carrier:Letter, Scientist:Lab, Influencer:Followers, Referee:Card`,
  Sports: `Football:Goal, Basketball:Hoop, Tennis:Net, Golf:Swing, Baseball:Diamond, Boxing:Gloves, Swimming:Lane, Cricket:Wicket,
Volleyball:Spike, Skateboarding:Kickflip, Surfing:Wave, Formula 1:Pit stop, Ice hockey:Puck, Rugby:Scrum, Table tennis:Paddle,
Bowling:Strike, Archery:Bullseye, Snowboarding:Slope, Wrestling:Pin, Cycling:Peloton, Badminton:Shuttle, Karate:Belt, Fencing:Sword,
Darts:Board, Chess:Checkmate, Climbing:Grip, Marathon:Distance, Esports:Ping, Pickleball:Paddle, Sumo:Ring`,
  Brands: `Nike:Swoosh, Apple:Bite, McDonald's:Arches, Coca-Cola:Red, Tesla:Electric, Lego:Bricks, Netflix:Binge, Starbucks:Siren,
IKEA:Flatpack, Adidas:Stripes, Amazon:Prime, Google:Search, Disney:Castle, Spotify:Playlist, Samsung:Galaxy, Red Bull:Wings,
Ferrari:Horse, Gucci:Luxury, Supreme:Box logo, PlayStation:Buttons, Nintendo:Switch, YouTube:Subscribe, TikTok:Scroll, Instagram:Story,
Uber:Ride, Lamborghini:Bull, Rolex:Watch, KFC:Colonel, Subway:Footlong, Oreo:Twist`,
};

export type WordEntry = { word: string; clue: string };

export const IMPOSTER_CATEGORIES: Record<string, WordEntry[]> = Object.fromEntries(
  Object.entries(RAW).map(([cat, list]) => [
    cat,
    list
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const i = s.lastIndexOf(":");
        return { word: s.slice(0, i).trim(), clue: s.slice(i + 1).trim() };
      }),
  ]),
);

export const CATEGORY_NAMES = Object.keys(IMPOSTER_CATEGORIES);

/** Random word from the chosen categories (all categories when none are chosen). */
export function pickWord(categories: string[]): WordEntry & { category: string } {
  const cats = categories.filter((c) => IMPOSTER_CATEGORIES[c]);
  const pool = (cats.length ? cats : CATEGORY_NAMES).flatMap((c) => IMPOSTER_CATEGORIES[c].map((e) => ({ ...e, category: c })));
  return pool[Math.floor(Math.random() * pool.length)];
}

/** The six reactions players can throw during an online game. Lively, not a second language. */
export const REACTIONS = ["👀", "🤨", "😬", "😂", "🔥", "💀"];
