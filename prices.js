/* Grobe Preisschätzung. Eine Tabelle mit typischen Supermarktpreisen (Discounter, Deutschland, Ende 2026),
   die über den Zutaten-Schlüssel (z.B. "hähnchenbrustfilet") gefunden wird. Gerechnet wird immer nach
   verbrauchter Menge: 2 EL Sojasauce kosten anteilig ein paar Cent, nicht die ganze Flasche.
   Eigene Preise (state.prices) gehen vor. */
"use strict";

// [Muster, Angaben]. Reihenfolge zählt: das erste passende Muster gewinnt, deshalb stehen
// zusammengesetzte Wörter (Tomatenmark, Kokosmilch, Erdnussbutter …) vor den kurzen (Tomate, Milch, Butter).
// kg = Euro pro kg bzw. Liter · st = Gramm pro Stück · stk = Euro pro Stück (statt kg)
// bund = Gramm pro Bund · dose = Gramm pro Dose · pck = Gramm pro Packung · dens = Gramm pro ml
// pr = Eiweiß in g pro 100 g (für die Plausibilitätsprüfung der Nährwerte, eher großzügig angesetzt)
const W = "(^| )"; const E = "( |$)";
const PRICE_TABLE = [
  ["wasser|water|eiswürfel", { kg: 0 , pr: 0 }],
  // Brühe: Pulver/Würfel teuer pro kg, fertige Brühe (in ml) billig
  ["brühpulver|brühe pulver|brühwürfel|bouillon cube|stock cube|bouillon pulver|brühe instant|gemüsebrühpulver", { kg: 12, st: 10, pck: 10 , pr: 3 }],
  ["brühe|bouillon|broth|stock|fond", { kg: 0.4, dose: 400 , pr: 0.5 }],
  ["demi glace", { kg: 20, pck: 30 , pr: 5 }],
  // Pasten, Saucen, Öle, Säfte, Stärke
  ["tomatenmark|tomato paste", { kg: 4, pck: 70 , pr: 4 }],
  ["getrocknete tomaten|sun dried|sundried", { kg: 15 , pr: 14 }],
  ["passiert|passata|stückige tomaten|gehackte tomaten|crushed tomato|diced tomato|canned tomato|tomatensugo|tomatensauce|tomato sauce|marinara|pizzatomaten|dosentomaten|geschälte tomaten", { kg: 1.8 , pr: 1.3 }],
  ["currypaste|curry paste", { kg: 15, pck: 50 , pr: 2 }],
  ["pesto|basilikumpaste", { kg: 12, glas: 190 , pr: 5 }],
  ["ajvar|miso|enchilada|salsa|pico de gallo|fischsauce|fish sauce|austernsauce|oyster sauce|hoisin|teriyaki", { kg: 8 , pr: 2 }],
  ["sojasauce|sojasoße|soja sauce|soy sauce|tamari", { kg: 5 , pr: 3 }],
  ["worcester", { kg: 8 , pr: 0 }],
  ["sriracha|hot sauce|sambal|chilisauce|chili sauce|sweet chili|tabasco|harissa|gochujang", { kg: 9 , pr: 1 }],
  ["ketchup|bbq|barbecue", { kg: 3 , pr: 1 }],
  ["mayonnaise|mayo|remoulade|aioli|dressing", { kg: 4 , pr: 1 }],
  ["senf|mustard", { kg: 3 , pr: 6 }],
  ["balsamicocreme|balsamico creme|balsamic glaze", { kg: 8 , pr: 0 }],
  ["gewürzgurke|essiggurke|cornichon|pickle", { kg: 4, glas: 350 , pr: 0.5 }],
  ["essig|vinegar|balsamico", { kg: 3 , pr: 0 }],
  ["avocadoöl|avocado oil", { kg: 15 , pr: 0 }],
  ["olivenöl|olive oil", { kg: 10 , dens: 0.5 , pr: 0 }],
  ["sesamöl|sesame oil", { kg: 12 , pr: 0 }],
  ["cooking spray|kochspray", { kg: 10 , pr: 0 }],
  ["öl|oil", { kg: 3 , pr: 0 }],
  ["kokosmilch|coconut milk|kokoscreme|coconut cream", { kg: 4, dose: 400 , pr: 2 }],
  ["erdnussbutter|peanut butter|mandelmus|tahini|tahin|sesampaste", { kg: 8 , pr: 25 }],
  ["buttermilch|buttermilk", { kg: 1.5 , pr: 3.5 }],
  ["butterschmalz|ghee", { kg: 12 , pr: 0 }],
  ["zitronensaft|lemon juice", { kg: 3 , pr: 0.4 }],
  ["limettensaft|lime juice", { kg: 6 , pr: 0.4 }],
  ["orangensaft|orange juice", { kg: 2 , pr: 0.7 }],
  ["stärke|starch|cornstarch|maizena", { kg: 3 , pr: 0 }],
  ["backpulver|baking powder|natron|baking soda|hefe|yeast", { kg: 10, pck: 15 , pr: 3 }],
  ["weißwein|rotwein|(?<!sch)wein|wine|sherry|mirin|sake", { kg: 5 , pr: 0 }],
  ["honig|honey", { kg: 8 , pr: 0.3 }],
  ["ahornsirup|maple|agavendicksaft|agave", { kg: 20 , pr: 0 }],
  ["kokoszucker|coconut sugar|brown sugar|brauner zucker", { kg: 5 , dens: 0.85 , pr: 0 }],
  // Gewürze und getrocknete Kräuter
  ["paprikapulver|paprika edelsüß|paprika rosenscharf|smoked paprika|geräuchertes paprika|paprika powder", { kg: 30, pck: 10 , dens: 0.5 , pr: 3 }],
  ["pulver|powder|gewürz|seasoning|spice|flakes|chiliflocken|chili flocken|pul biber|cumin|kreuzkümmel|kurkuma|turmeric|zimt|cinnamon|muskat|nutmeg|curry|garam masala|lorbeer|bay lea|nelke|piment|kardamom|cardamom|koriandersamen|fenchelsamen|cayenne|za atar|sumach|kräuter der provence|italienische kräuter|ras el hanout", { kg: 30, st: 1, pck: 10 , dens: 0.5 , pr: 3 }],
  // Paprika und Chili als Gemüse (nach dem Pulver)
  ["bell pepper|red pepper( |$)|green pepper( |$)|yellow pepper|paprika|spitzpaprika|peperoni|poblano", { kg: 3.5, st: 160 , dens: 0.5 , pr: 1 }],
  ["chili|jalapeñ|jalapen|chilischote|peperoncini", { kg: 10, st: 15 , dens: 0.5 , pr: 2 }],
  ["pfeffer|pepper", { kg: 25, st: 1 , pr: 3 }],
  [W + "(salz|salt|meersalz|sea salt)" + E, { kg: 0.6 , pr: 0 }],
  // Fleisch, Fisch, Eier
  ["racks? .*rib", { kg: 9, st: 900, pr: 18 }],
  ["hähnchenbrust|hühnerbrust|hähnchenfilet|hähnchen filet|hähnchengeschnetzeltes|chicken breast|chicken tender|hähnchenschnitzel", { kg: 10, st: 180 , dens: 0.6 , pr: 24 }],
  ["hähnchenschenkel|hähnchenkeule|hühnerkeule|chicken thigh|chicken leg|drumstick", { kg: 6, st: 150 , pr: 19 }],
  ["ganzes hähnchen|whole chicken|poularde|bauernhähnchen|grillhähnchen|brathähnchen|suppenhuhn|" + W + "(hähnchen|huhn|chicken)$", { kg: 7, st: 1200, dens: 0.6, pr: 20 }],
  ["hähnchen|hühnchen|huhn|hühner|chicken|poulet|geflügel", { kg: 8, st: 180 , dens: 0.6 , pr: 25 }],
  ["putenbrust|putenschnitzel|putenfilet|turkey breast|putengeschnetzeltes", { kg: 12, st: 180 , pr: 24 }],
  ["pute|truthahn|turkey", { kg: 10, st: 150 , pr: 22 }],
  ["rinderhack|hackfleisch vom rind|rinderhackfleisch|ground beef|beef mince|minced beef", { kg: 11 , pr: 21 }],
  [W + "(hack|faschiertes)|ground meat|mince( |$)", { kg: 9 , pr: 20 }],
  ["rinderfilet|beef tenderloin|filet mignon", { kg: 45, st: 180 , pr: 22 }],
  ["hüftsteak|rumpsteak|entrecote|steak|sirloin|flank|roastbeef", { kg: 28, st: 200 , pr: 23 }],
  ["rind|beef|gulasch", { kg: 16, st: 200 , pr: 22 }],
  ["schweinefilet|pork tenderloin", { kg: 13, st: 400 , pr: 22 }],
  ["speck|bacon|pancetta|schinkenwürfel|guanciale", { kg: 14, sch: 15, pck: 125 , pr: 15 }],
  ["schinken|" + W + "ham" + E + "|prosciutto|serrano", { kg: 22, sch: 15, pck: 100 , pr: 22 }],
  ["chorizo|salami|wurst|sausage|bratwurst|würstchen|kabanos|mettwurst", { kg: 12, st: 100 , pr: 18 }],
  ["schwein|pork|kotelett|schnitzel|nacken", { kg: 9, st: 180 , pr: 22 }],
  ["lamm|lamb", { kg: 20, st: 150 , pr: 20 }],
  ["lachs|salmon", { kg: 22, st: 125 , pr: 21 }],
  ["thunfisch|tuna", { kg: 10, dose: 150 , pr: 26 }],
  ["garnele|shrimp|prawn|scampi|krabben|gambas", { kg: 20 , st: 20 , pr: 19 }],
  ["kabeljau|seelachs|dorsch|cod|pollock|tilapia|forelle|trout|zander|seehecht|seezunge|rotbarbe|hering|dorade|wolfsbarsch|fisch|fish|pangasius|alaska", { kg: 14, st: 125 , pr: 20 }],
  ["jakobsmuschel|scallop|muschel|mussel|tintenfisch|calamar|squid", { kg: 30 , pr: 17 }],
  ["tofu", { kg: 7, pck: 200 , pr: 15 }],
  ["tempeh|seitan", { kg: 12, pck: 200 , pr: 22 }],
  ["eiweiß|egg white|eiklar", { kg: 4, st: 33 , pr: 11 }],
  [W + "(ei|eier|egg|eggs|eigelb|egg yolk|egg yolks)" + E, { stk: 0.3, st: 60 , pr: 13 }],
  // Milchprodukte
  ["magerquark|quark|speisequark", { kg: 3, becher: 500 , pr: 13 }],
  ["skyr", { kg: 4, becher: 450 , pr: 11 }],
  ["hüttenkäse|cottage|körniger frischkäse", { kg: 5, becher: 200 , pr: 13 }],
  ["griechischer joghurt|greek yogurt|greek yoghurt|griechisch", { kg: 4.5, becher: 500 , pr: 10 }],
  ["joghurt|yogurt|yoghurt", { kg: 2, becher: 500 , pr: 4.5 }],
  ["frischkäse|cream cheese|ricotta|mascarpone", { kg: 6, pck: 200 , pr: 8 }],
  ["mozzarella|burrata", { kg: 8, st: 125, pck: 125 , dens: 0.45 , pr: 19 }],
  ["feta|hirtenkäse|schafskäse|halloumi|grillkäse", { kg: 10, pck: 200 , dens: 0.5 , pr: 18 }],
  ["parmesan|hartkäse|grana|pecorino|parmigiano", { kg: 18 , dens: 0.4 , pr: 35 }],
  ["käse|cheese|cheddar|gouda|emmentaler|bergkäse|gruyere|edamer|monterey", { kg: 10, sch: 25 , dens: 0.45 , pr: 27 }],
  ["saure sahne|sauerrahm|schmand|crème fraîche|creme fraiche|cr me fra che|sour cream|crème|creme", { kg: 4.5, becher: 200 , pr: 3 }],
  ["sahne|cream|rahm", { kg: 4, becher: 200 , pr: 2.5 }],
  ["milch|milk|drink", { kg: 1.1 , pr: 3.5 }],
  ["butter(?!nut|milch|milk|schmalz)|margarine", { kg: 9 , pr: 1 }],
  // Beilagen und Getreide
  ["süßkartoffel|sweet potato|süsskartoffel", { kg: 3, st: 300 , dens: 0.5 , pr: 1.6 }],
  ["kartoffel|potato|drillinge", { kg: 1.5, st: 150 , dens: 0.5 , pr: 2 }],
  ["gnocchi|schupfnudel", { kg: 4, pck: 500 , pr: 5 }],
  ["cooked rice|cooked quinoa|gekochter reis|cooked brown rice|cooked white rice", { kg: 1, dens: 0.8 , pr: 3 }],
  ["reis|rice|basmati|jasmin|risotto", { kg: 2.5 , dens: 0.8 , pr: 8 }],
  ["quinoa", { kg: 8 , dens: 0.75 , pr: 14 }],
  ["couscous|bulgur|hirse|polenta|graupen", { kg: 3 , dens: 0.75 , pr: 13 }],
  ["nudel|pasta|spaghetti|penne|fusilli|orzo|tagliatelle|linguine|rigatoni|lasagne|makkaroni|macaroni|noodle|farfalle|tortellini|conchiglie|fettuccine|spätzle|ravioli|ramen|udon|mie nudel", { kg: 2.2, pck: 500 , pr: 13 }],
  ["haferflocken|oats|oatmeal", { kg: 1.5 , dens: 0.4 , pr: 14 }],
  ["semmelbrösel|paniermehl|panko|breadcrumb|bread crumb", { kg: 3 , dens: 0.45 , pr: 11 }],
  ["mehl|flour", { kg: 0.8 , dens: 0.55 , pr: 11 }],
  ["tortilla|wrap|fladenbrot|pita|naan|taco shell", { kg: 6, st: 60, pck: 400 , pr: 9 }],
  ["brot|toast|bread|brötchen|burger bun|baguette|ciabatta|bagel", { kg: 4, st: 70, sch: 35 , pr: 10 }],
  // Hülsenfrüchte
  ["sojasprossen|bean sprout|mungbohnensprossen|sprossen", { kg: 6, dens: 0.4 , pr: 3 }],
  ["kichererbse|chickpea|garbanzo", { kg: 3 , dens: 0.65 , pr: 20 }],
  ["linsen|lentil", { kg: 3 , dens: 0.65 , pr: 24 }],
  ["grüne bohnen|buschbohnen|brechbohnen|green bean|prinzessbohnen|stangenbohnen", { kg: 6 , dens: 0.65 , pr: 2 }],
  ["edamame", { kg: 8 , dens: 0.65 , pr: 12 }],
  ["bohne|bean|kidney", { kg: 2.5 , dens: 0.65 , pr: 22 }],
  ["zuckerschote|snap pea|snow pea|mangetout", { kg: 10 , dens: 0.65 , pr: 3 }],
  ["erbse|peas?" + E, { kg: 3 , dens: 0.65 , pr: 7 }],
  ["mais|corn", { kg: 3, dose: 285, st: 250 , dens: 0.65 , pr: 4 }],
  // Kräuter, frisch oder getrocknet
  ["petersilie|parsley|koriander|cilantro|coriander|basilikum|basil|majoran|marjoram|kerbel|zaatar|schnittlauch|chive|dill|minze|mint|rosmarin|rosemary|thymian|thyme|oregano|salbei|sage|estragon|kräuter|herb|zitronengras|lemongrass", { kg: 30, st: 3, bund: 25, pck: 25 , dens: 0.2 , pr: 3 }],
  // Gemüse
  ["frühlingszwiebel|lauchzwiebel|green onion|scallion|spring onion", { kg: 6, st: 15, bund: 100 , dens: 0.5 , pr: 2 }],
  ["zwiebel|onion|schalotte|shallot", { kg: 1.5, st: 100 , dens: 0.5 , pr: 1.5 }],
  ["knoblauch|garlic", { kg: 8, st: 5, pck: 15 , pr: 6 }],
  ["karotte|möhre|mohrrübe|carrot", { kg: 1.2, st: 100, bund: 500 , dens: 0.5 , pr: 1 }],
  ["tomate|tomato", { kg: 3, st: 100 , dens: 0.5 , pr: 1 }],
  ["zucchini|courgette", { kg: 2.5, st: 250 , dens: 0.5 , pr: 2 }],
  ["aubergine|eggplant", { kg: 3, st: 300 , dens: 0.5 , pr: 1.5 }],
  ["brokkoli|broccoli|brokoli", { kg: 3, st: 400 , dens: 0.5 , pr: 4 }],
  ["blumenkohl|cauliflower", { kg: 2.5, st: 800 , dens: 0.5 , pr: 2.5 }],
  ["rosenkohl|brussels sprout", { kg: 4 , dens: 0.5 , pr: 4 }],
  ["spinat|spinach|mangold|chard", { kg: 8 , dens: 0.15 , pr: 3 }],
  ["rucola|arugula|rocket", { kg: 15, bund: 80 , dens: 0.15 , pr: 3 }],
  ["gurke|cucumber", { kg: 2, st: 400 , pr: 1 }],
  ["salat|greens|mesclun|watercress|kresse|lettuce|romaine|eisberg|kopfsalat|radicchio|endivie|chicorée", { kg: 8, st: 250 , dens: 0.15 , pr: 1.5 }],
  ["champignon|pilz|mushroom|shiitake|egerling|kräuterseitling", { kg: 5 , dens: 0.3 , pr: 3.5 }],
  ["lauch|porree|leek", { kg: 2.5, st: 300 , dens: 0.5 , pr: 2 }],
  ["knollensellerie|celeriac|celery root", { kg: 2, st: 800, dens: 0.5 , pr: 1.5 }],
  ["sellerie|celery|staudensellerie", { kg: 2.5, st: 50, bund: 500 , dens: 0.5 , pr: 1.5 }],
  ["spargel|asparagus", { kg: 8, bund: 500 , pr: 2.5 }],
  ["kürbis|pumpkin|squash|butternut", { kg: 2, st: 1000 , dens: 0.5 , pr: 1.5 }],
  ["kohl|cabbage|wirsing|pak choi|bok choy|kale|grünkohl", { kg: 2, st: 1000 , dens: 0.5 , pr: 2.5 }],
  ["rote bete|rote beete|beetroot|beets?" + E, { kg: 2, st: 150 , dens: 0.5 , pr: 2 }],
  ["fenchel|fennel", { kg: 3, st: 300 , dens: 0.5 , pr: 1.5 }],
  ["pastinake|petersilienwurzel|suppengrün|suppengemüse|steckrübe|topinambur|parsnip|turnip", { kg: 2, bund: 600, st: 150, dens: 0.5 , pr: 1.5 }],
  ["radieschen|radish|rettich", { kg: 5, bund: 200, st: 15 , dens: 0.5 , pr: 1 }],
  ["ingwer|ginger", { kg: 5, st: 30 , pr: 2 }],
  ["oliven|olive|kapern|caper", { kg: 10, glas: 150 , pr: 1.5 }],
  ["avocado", { stk: 1.0, st: 150 , dens: 0.5 , pr: 2 }],
  // Obst
  ["zitrone|lemon", { stk: 0.5, st: 100 , pr: 1 }],
  ["limette|lime", { stk: 0.4, st: 70 , pr: 1 }],
  ["apfel|äpfel|apple", { kg: 2.5, st: 180 , pr: 0.3 }],
  ["orange|mandarine", { kg: 2, st: 200 , pr: 1 }],
  ["birne|pear|nektarine|pfirsich|peach|pflaume|plum|trauben|grape", { kg: 3, st: 150 , pr: 0.5 }],
  ["banane|banana", { kg: 1.5, st: 120 , pr: 1.2 }],
  ["mango", { stk: 1.5, st: 300 , dens: 0.5 , pr: 0.8 }],
  ["ananas|pineapple", { kg: 3, st: 1000 , dens: 0.5 , pr: 0.5 }],
  ["beere|berry|berries|himbeer|blaubeer|heidelbeer|erdbeer", { kg: 10 , dens: 0.6 , pr: 1 }],
  ["rosine|raisin|cranberr|datteln|dates", { kg: 8 , dens: 0.6 , pr: 3 }],
  // Nüsse, Kerne
  ["pinienkern|pine nut", { kg: 35 , dens: 0.6 , pr: 14 }],
  ["sonnenblumenkern|kürbiskern|pumpkin seed|sunflower seed|leinsamen|chia", { kg: 5 , dens: 0.6 , pr: 22 }],
  ["sesam|sesame", { kg: 8 , dens: 0.6 , pr: 18 }],
  ["erdnuss|erdnüsse|peanut|cashew|walnuss|walnüsse|walnut|mandel|almond|haselnuss|hazelnut|pistazie|pistachio|pekannuss|pecan|nüsse|nuts", { kg: 14 , dens: 0.6 , pr: 22 }],
  ["zucker|sugar|puderzucker", { kg: 1 , dens: 0.85 , pr: 0 }],
  ["schokolade|chocolate|kakao|cocoa", { kg: 10 , pr: 8 }],
  // Seltenere und internationale Zutaten
  ["entenbrust|entenkeule|duck", { kg: 18, st: 300 , pr: 18 }],
  ["bison", { kg: 25 , pr: 20 }],
  ["kalb|veal", { kg: 30, st: 150 , pr: 21 }],
  ["spareribs|pork rib|back rib|kasseler|kassler", { kg: 9 , pr: 18 }],
  ["suppenknochen|beef bone", { kg: 5 , pr: 0 }],
  ["sardelle|anchov", { kg: 25, st: 4 , pr: 25 }],
  ["paneer", { kg: 12 , pr: 18 }],
  ["schmalz|lard", { kg: 5 , pr: 0 }],
  ["hummus", { kg: 8 , pr: 7 }],
  ["kimchi", { kg: 10, dens: 0.8 , pr: 2 }],
  ["sauerkraut", { kg: 2.5, dose: 500 , pr: 1.5 }],
  ["pizzateig|blätterteig|pizza dough|puff pastry", { kg: 5, st: 270, pck: 400 , pr: 7 }],
  ["taco schalen|taco-schalen", { kg: 12, st: 12 , pr: 7 }],
  ["farro|dinkel|grieß|orecchiette", { kg: 3, dens: 0.75 , pr: 13 }],
  ["schälerbsen|split pea|chana dal|toor dal|moong dal", { kg: 4, dens: 0.8 , pr: 23 }],
  ["bratwürste", { kg: 9, st: 100 , pr: 14 }],
  ["gemüsemischung", { kg: 3, dens: 0.6 , pr: 2 }],
  ["pommes|french fries", { kg: 2.5 , pr: 3 }],
  ["galgant|okra|artischocke|tomatillo|jicama|yuca|nopales|pfifferling", { kg: 9, st: 200, dose: 240, dens: 0.6 , pr: 2 }],
  ["aprikose|apricot|kiwi|papaya", { kg: 5, st: 80 , pr: 1 }],
  ["kokosraspel|kokosflocken", { kg: 7, dens: 0.4 , pr: 6 }],
  ["nori|kombu|bonito|wan[ -]tan|wonton", { kg: 30, st: 5 , pr: 8 }],
  ["melasse|molasses", { kg: 7 , pr: 0 }],
  ["sternanis|star anise|kümmel|bockshornklee|soßenbinder|zatar|achiote|msg|asafoetida|mohn", { kg: 25, st: 1, dens: 0.5 , pr: 0 }],
  ["safran|saffron", { kg: 4000, st: 0.1, dens: 0.1 , pr: 0 }],
  ["vanilleextrakt|vanilla", { kg: 80 , pr: 0 }],
  ["bier|beer", { kg: 2 , pr: 0.5 }],
  ["bulgogi|asia[ -]sauce|scharfe sauce|adobo", { kg: 9 , pr: 1 }],
];
const PRICE_RULES = PRICE_TABLE.map(([re, o]) => [new RegExp(re, "i"), o]);
const PRICE_FALLBACK = { kg: 6, stk: null, st: 100 };

const priceCache = new Map(); // Zutaten-Schlüssel -> Tabelleneintrag
function priceRule(key) {
  if (priceCache.has(key)) return priceCache.get(key);
  let hit = null;
  for (const [re, o] of PRICE_RULES) { if (re.test(key)) { hit = o; break; } }
  priceCache.set(key, hit);
  return hit;
}

// Menge in Gramm (bzw. ml, Dichte ~1) umrechnen
function gramsOf(q, u, o) {
  switch (u) {
    case "g": return q;
    case "ml": return q * (o.dens || 1);  // Tassen sind schon in ml umgerechnet; Blätter wiegen pro ml viel weniger
    case "EL": return q * 15 * (o.dens || 1);
    case "TL": return q * 5 * (o.dens || 1);
    case "Prise": return q * 0.4;
    case "Msp": return q * 0.3;
    case "Schuss": return q * 10;
    case "Handvoll": return q * 30;
    case "Zehe": return q * 5;
    case "Scheibe": return q * (o.sch || 25);
    case "Dose": return q * (o.dose || 400);
    case "Glas": return q * (o.glas || 300);
    case "Becher": return q * (o.becher || 200);
    case "Pck": return q * (o.pck || 200);
    case "Bund": return q * (o.bund || 250);
    default: return q * (o.st || 100); // Stk oder ohne Einheit
  }
}

/* Preis in Euro für eine Menge einer Zutat. Gibt { eur, known } zurück; known=false heißt:
   nicht in der Tabelle, mit einem Durchschnittspreis geschätzt. q == null (z.B. "Salz") kostet nichts. */
function ingredientPrice(key, q, u, skey) {
  if (q == null || !(q > 0)) return { eur: 0, known: true };
  // skey = deutscher Einkaufsname (zutaten.js): hilft, wenn der Originalname nicht in der Tabelle steht
  const rule = priceRule(key) || (skey && priceRule(skey)) || null;
  const o = rule || PRICE_FALLBACK;
  const own = state.prices && ((skey && state.prices[skey]) || state.prices[key]);
  const pieceUnit = u === "Stk" || u === "";
  if (own && own.e != null) {
    if (own.per === "Stk") {
      const pieces = pieceUnit ? q : gramsOf(q, u, o) / (o.st || 100);
      return { eur: pieces * own.e, known: true };
    }
    return { eur: gramsOf(q, u, o) / 1000 * own.e, known: true };
  }
  const table = o.stk != null
    ? { eur: (pieceUnit ? q : gramsOf(q, u, o) / (o.st || 100)) * o.stk, known: !!rule }
    : { eur: gramsOf(q, u, o) / 1000 * o.kg, known: !!rule };
  // Wochenangebot eines gewählten Markts (angebote.js) geht vor die Tabelle; save = Ersparnis gegenüber der Tabelle
  // Verglichen wird mit dem Tabellenpreis des Einkaufsnamens, der ist verlässlicher als der Originaltext
  // („Beefsteakhack“ träfe sonst den Steak-Preis)
  const srule = (skey && priceRule(skey)) || rule;
  const off = typeof offerPrice === "function" ? offerPrice(skey || key, srule) : null;
  if (off) {
    const amount = off.per === "Stk" ? (pieceUnit ? q : gramsOf(q, u, o) / (o.st || 100)) : gramsOf(q, u, o) / 1000;
    const eur = amount * off.e;
    // Mengen immer mit derselben Umrechnung (o) wie bisher, nur der Preis kommt vom Einkaufsnamen
    const base = !srule ? null : srule.stk != null ? (pieceUnit ? q : gramsOf(q, u, o) / (o.st || 100)) * srule.stk : gramsOf(q, u, o) / 1000 * srule.kg;
    return { eur, known: true, offer: off.o, save: base != null ? Math.max(0, base - eur) : 0 };
  }
  return table;
}

// Rezeptpreis pro Rezeptportion (Cache, wird bei Preisänderungen geleert)
const recipePriceCache = new Map();
const NO_AMOUNT_OK = /\b(serv(e|ing)|garnish|optional|toppings?|servieren|garnieren|taste)\b/i;
function recipePrice(r) {
  if (recipePriceCache.has(r)) return recipePriceCache.get(r);
  let eur = 0, unknown = 0, save = 0;
  // Fehlen Mengen, wäre die Summe zu niedrig (im Extremfall 0,00 €). Gewürze, Wasser und Garnitur zählen dabei nicht.
  let given = 0, missing = 0, meat = false, noMeat = false;
  const offers = []; // [{ o: Angebot, save: Ersparnis fürs ganze Rezept }]
  for (const i of r.ing || []) {
    const key = i.k || String(i.n || "").toLowerCase();
    if (!key) continue;
    const shop = shopNameOf(i);
    if (!(shop.e && (shop.e.basic || shop.e.aisle === "gewuerz")) && !/\b(water|wasser|salt|salz)\b/i.test(i.n)) {
      const main = !!shop.e && shop.e.aisle === "fleisch";
      if (i.q != null) { given++; if (main) meat = true; }
      else if (!NO_AMOUNT_OK.test(i.t || "")) { missing++; if (main) noMeat = true; }
    }
    if (i.q == null) continue;
    const p = ingredientPrice(key, i.q, i.u, shop.key);
    eur += p.eur;
    if (!p.known) unknown++;
    if (p.offer) {
      const hit = offers.find(x => x.o === p.offer);
      if (hit) hit.save += p.save; else offers.push({ o: p.offer, save: p.save });
      save += p.save;
    }
  }
  offers.sort((a, b) => b.save - a.save);
  const n = r.servings || 1;
  const incomplete = !(eur > 0) || (noMeat && !meat) || (missing >= 3 && missing > given * 2);
  const res = { perServing: eur / n, incomplete, unknown, offers, savePerServing: save / n };
  recipePriceCache.set(r, res);
  return res;
}
function clearPriceCache() { recipePriceCache.clear(); }

// Preis einer Mahlzeit in deiner Portionsgröße
function mealPrice(r) { return recipePrice(r).perServing * factorFor(r); }
// false, wenn dem Rezept zu viele Mengen fehlen, um einen Preis zu nennen
function hasPrice(r) { return !recipePrice(r).incomplete; }
function mealPriceText(r) { return hasPrice(r) ? "ca. " + fmtEur(mealPrice(r)) : "Preis unbekannt"; }
// Günstigste zuerst, Rezepte ohne Preis ans Ende
function byMealPrice(a, b) { return hasPrice(b) - hasPrice(a) || (hasPrice(a) ? mealPrice(a) - mealPrice(b) : 0); }
// Ersparnis durch Angebote für eine Mahlzeit in deiner Portionsgröße
function mealSaving(r) { return recipePrice(r).savePerServing * factorFor(r); }
function fmtEur(x) { return x == null ? "–" : Number(x).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €"; }

// ------------------------------------------------------------------ Mengen in Klammern

/* "1 (ca. 200 g) Hähnchenfilet" oder "2 Zwiebeln (à 80 g)": die Grammangabe in der Klammer wird zur
   eigentlichen Menge, damit sie beim Skalieren mitwächst (vorher blieb "ca. 200 g" stehen, auch bei 3 Filets).
   Die Stückzahl bleibt als pcs/pu erhalten und wird mit angezeigt. Mehrfach aufrufen schadet nicht. */
const PAREN_AMT = /\(([^()]*?)(\d+(?:[.,]\d+)?)\s*(?:[-–]\s*\d+(?:[.,]\d+)?\s*)?(kg|g|ml|l)(?![a-zäöü])([^()]*)\)/i;
const PIECE_UNITS = ["", "Stk", "Scheibe", "Dose", "Glas", "Pck", "Becher", "Bund", "Zehe"];
const CONTAINER_UNITS = ["Dose", "Glas", "Pck", "Becher"];
function normalizeIng(i) {
  if (!i || i.q == null || i.pcs != null || i.u === "g") return i;
  const m = String(i.t || "").match(PAREN_AMT);
  if (!m) return i;
  const pieceish = PIECE_UNITS.includes(i.u);
  if (!pieceish && i.u !== "ml") return i;
  let amt = parseFloat(m[2].replace(",", ".")) * (/^(kg|l)$/i.test(m[3]) ? 1000 : 1);
  const unit = /^(ml|l)$/i.test(m[3]) ? "ml" : "g";
  const each = /(^|[\s(;,])(à|á|je|each)(\s|$)/i.test(m[1]) || CONTAINER_UNITS.includes(i.u);
  if (each) { if (!pieceish) return i; amt *= i.q; }
  if (!(amt > 0)) return i;
  const out = Object.assign({}, i, { q: Math.round(amt * 10) / 10, u: unit, n: String(i.n).replace(PAREN_AMT, " ").replace(/\s+/g, " ").trim() });
  if (pieceish) { out.pcs = i.q; out.pu = i.u; }
  return out;
}

// ------------------------------------------------------------------ Eiweiß aus den Zutaten nachrechnen

/* Schätzt das Eiweiß pro Rezeptportion aus den Zutatenmengen. Gibt null zurück, wenn das nicht sicher geht
   (eiweißreiche Zutat ohne Menge, oder eine größere Zutat, die die Tabelle nicht kennt). */
const PROTEIN_WORDS = /hähnchen|hühnchen|huhn|chicken|pute|turkey|rind|beef|schwein|pork|kotelett|schnitzel|medaillon|gulasch|gyros|hack|lamm|lamb|lachs|salmon|thunfisch|tuna|garnele|shrimp|fisch|fish|filet|steak|tofu|tilapia|kabeljau|seelachs/gi;
function proteinEstimate(r) {
  let g = 0, main = 0;
  const keys = [];
  for (const i of r.ing || []) {
    const key = i.k || String(i.n || "").toLowerCase();
    keys.push(key);
    const rule = priceRule(key);
    if (i.q == null) { if (rule && rule.pr >= 8) return null; continue; }
    const o = rule || PRICE_FALLBACK;
    const grams = gramsOf(i.q, i.u, o);
    if (!rule) { if (grams > 30) return null; continue; }
    g += grams * (rule.pr || 0) / 100;
    if (rule.pr >= 15 && grams >= 50) main++;
  }
  // Zutatenliste vermutlich unvollständig (z.B. Fleisch im Titel, aber nicht in den Zutaten): lieber nichts sagen
  if (!main) return null;
  const all = keys.join(" ");
  const inTitle = String(r.title || "").toLowerCase().match(PROTEIN_WORDS) || [];
  if (inTitle.some(w => !all.includes(w))) return null;
  return r.servings ? g / r.servings : null;
}

/* Prüft die Eiweißangabe der Quelle. Liegt sie deutlich über dem, was die Zutaten hergeben,
   wird der berechnete Wert genommen und die Quellangabe in pSrc gemerkt. Nur nach unten, weil
   zu viel angezeigtes Eiweiß beim Planen schadet; eigene und von Hand geänderte Werte bleiben. */
function checkProtein(r) {
  if (r.pSrc != null || r.servSrc != null || r.pManual || r.src === "Eigenes Rezept") return;
  const est = proteinEstimate(r);
  if (est == null) return;
  r.pEst = Math.round(est);
  if (!(r.p > est * 1.45 && r.p - est > 10)) return;
  // Häufiger Fehler der Quelle: Nährwerte gelten fürs ganze Rezept, die Portionszahl ist aber zu hoch.
  // Dann passt die Portionszahl nicht, nicht das Eiweiß.
  const total = est * r.servings;
  const s2 = Math.max(1, Math.round(total / r.p));
  if (s2 < r.servings && Math.abs(total / s2 - r.p) / r.p < 0.3) {
    r.servSrc = r.servings; r.servings = s2; r.pEst = Math.round(total / s2);
    return;
  }
  r.pSrc = r.p; r.p = Math.round(est);
}
