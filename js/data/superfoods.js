// "Superfoods": small, light foods with a lot of energy or protein for little volume, for a stomach that gets full fast.
// All low FODMAP at these portions (Monash): peanut butter 2 tbsp, nuts a handful (no cashews or pistachios),
// dark chocolate 30 g, butter 1 tbsp, maple syrup 1 tbsp, firm banana 1, oats ½ dl, lactose-free milk 1 glass.
// items: [foodId, amount, unit] from the food base. free: a product that isn't in the food base.
const N = (en, nb) => ({ en, nb });

export const SUPER_CATS = [
  ['dense', N('Light calories', 'Lette kalorier')],
  ['drink', N('Drink it', 'Drikk det')],
  ['protein', N('Protein', 'Protein')],
];

export const SUPER = [
  // Little volume, lots of energy
  { id: 'pb', cat: 'dense', items: [['peanut-butter', 2, 'tbsp']], name: N('Peanut butter, 2 tbsp', 'Peanøttsmør, 2 ss'), how: N('On toast, rice cakes or a banana, or in a shake.', 'På toast, riskaker eller banan, eller i en shake.') },
  { id: 'mac', cat: 'dense', items: [['macadamia', 1, 'handful']], name: N('Macadamia nuts, a handful', 'Macadamianøtter, en neve'), how: N('The most energy per bite of any nut. Easy on the stomach.', 'Mest energi per bit av alle nøtter. Snille mot magen.') },
  { id: 'wal', cat: 'dense', items: [['walnuts', 1, 'handful']], name: N('Walnuts, a handful', 'Valnøtter, en neve'), how: N('A handful between meals is easy calories.', 'En neve mellom måltidene er lette kalorier.') },
  { id: 'pea', cat: 'dense', items: [['peanuts', 1, 'handful']], name: N('Peanuts, a handful', 'Peanøtter, en neve'), how: N('Energy and some protein. Keep a bag nearby.', 'Energi og litt protein. Ha en pose i nærheten.') },
  { id: 'choc', cat: 'dense', items: [['dark-choc', 5, 'square']], name: N('Dark chocolate, 5 squares', 'Mørk sjokolade, 5 ruter'), how: N('About 30 g is low FODMAP. Good after dinner.', 'Ca. 30 g er lav-FODMAP. Godt etter middag.') },
  { id: 'oil', cat: 'dense', items: [['oil', 1, 'tbsp']], name: N('Olive oil, 1 tbsp', 'Olivenolje, 1 ss'), how: N('Pour over rice, pasta or potatoes. You won\'t feel fuller.', 'Hell over ris, pasta eller poteter. Du blir ikke mer mett.') },
  { id: 'butter', cat: 'dense', items: [['butter', 1, 'tbsp']], name: N('Butter, 1 tbsp', 'Smør, 1 ss'), how: N('On bread, in eggs, on potatoes. Almost no lactose.', 'På brød, i egg, på poteter. Nesten ingen laktose.') },
  { id: 'cheese', cat: 'dense', items: [['cheese', 2, 'slice']], name: N('Cheese, 2 slices', 'Ost, 2 skiver'), how: N('Hard cheese like Norvegia is low in lactose. Energy and protein.', 'Hard ost som Norvegia har lite laktose. Energi og protein.') },
  { id: 'seeds', cat: 'dense', items: [['pumpkin-seeds', 2, 'tbsp']], name: N('Pumpkin seeds, 2 tbsp', 'Gresskarkjerner, 2 ss'), how: N('Sprinkle on yogurt, oats or rice.', 'Strø over yoghurt, havregrøt eller ris.') },
  { id: 'maple', cat: 'dense', items: [['maple', 1, 'tbsp']], name: N('Maple syrup, 1 tbsp', 'Lønnesirup, 1 ss'), how: N('Sweeten oats or yogurt. Low FODMAP, unlike honey.', 'Søt havregrøt eller yoghurt. Lav-FODMAP, i motsetning til honning.') },
  // Drinking is easier than chewing
  { id: 'bomb', cat: 'drink', items: [['lf-milk', 1, 'glass'], ['banana-firm', 1, 'piece'], ['peanut-butter', 2, 'tbsp'], ['oats', 0.5, 'dl'], ['whey', 1, 'mscoop']], name: N('The calorie shake', 'Kalori-shaken'), how: N('Blend: a glass of lactose-free milk, a firm banana, 2 tbsp peanut butter, ½ dl oats and a scoop of protein powder. Sip it over an hour if you need to.', 'Mos sammen: et glass laktosefri melk, en fast banan, 2 ss peanøttsmør, ½ dl havre og en skje proteinpulver. Drikk den over en time om du trenger.'), star: true },
  { id: 'shake', cat: 'drink', items: [['lf-milk', 1, 'glass'], ['whey', 1, 'mscoop']], name: N('Protein shake with milk', 'Proteinshake med melk'), how: N('Lactose-free milk instead of water doubles the calories.', 'Laktosefri melk i stedet for vann dobler kaloriene.') },
  { id: 'milk', cat: 'drink', items: [['lf-milk', 1, 'glass']], name: N('Glass of lactose-free whole milk', 'Glass laktosefri helmelk'), how: N('Drink between meals, not with them, so the meal fits too.', 'Drikk mellom måltidene, ikke til, så får du plass til maten også.') },
  { id: 'nutri', cat: 'drink', free: { kcal: 300, m: [18, 11.7, 30.5] }, name: N('Nutrition drink (e.g. Nutridrink Compact Protein, 125 ml)', 'Næringsdrikk (f.eks. Nutridrink Compact Protein, 125 ml)'), how: N('300 kcal in a small bottle. From the pharmacy. Low in lactose; ask your GP or pharmacist if it suits you.', '300 kcal i en liten flaske. Fra apoteket. Lite laktose; spør fastlegen eller apoteket om den passer for deg.'), check: true },
  // Protein without filling up
  { id: 'eggs', cat: 'protein', items: [['egg', 2, 'piece']], name: N('2 eggs', '2 egg'), how: N('Scrambled with a little butter: soft and easy.', 'Eggerøre med litt smør: mykt og lett.') },
  { id: 'tuna', cat: 'protein', items: [['tuna', 1, 'can']], name: N('Can of tuna', 'Boks tunfisk'), how: N('Lots of protein in a small amount. With mayo on rice cakes.', 'Mye protein i en liten mengde. Med majones på riskaker.') },
  { id: 'yog', cat: 'protein', items: [['lf-yogurt', 1, 'tub']], name: N('Lactose-free yogurt', 'Laktosefri yoghurt'), how: N('Top with seeds and maple syrup for more energy.', 'Topp med kjerner og lønnesirup for mer energi.') },
  { id: 'salmon', cat: 'protein', items: [['salmon-smoked', 2, 'slice']], name: N('Smoked salmon, 2 slices', 'Røkt laks, 2 skiver'), how: N('On bread with butter. Protein and good fat.', 'På brød med smør. Protein og godt fett.') },
  { id: 'whey', cat: 'protein', items: [['whey', 1, 'mscoop']], name: N('Scoop of protein powder', 'Skje proteinpulver'), how: N('Stir into yogurt or oats if a shake feels like too much.', 'Rør inn i yoghurt eller grøt hvis en shake blir for mye.') },
];
