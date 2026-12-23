/* Einkaufsliste nach Supermarkt-Abteilungen sortieren.
   Grobe Zuordnung per Stichwort (deutsch + englisch), Reihenfolge wie ein typischer Gang durch den Laden. */
"use strict";

const AISLES = [
  ["tk", "Tiefkühl", /\b(tk|tiefgekühlt|frozen|tiefkühl)/i],
  ["trocken", "Nudeln, Reis & Konserven", /(kokosmilch|coconut milk|kidney|kichererbse|chickpea|linsen|lentil|passata|stückige tomaten|gehackte tomaten|crushed tomato|diced tomatoes|tomatenmark|tomato paste|brühe|broth|stock|bouillon|aus der dose|\bdose\b|canned|oliven(?!öl)|olives|kapern|capers|weiße bohnen|black beans|schwarze bohnen)/i],
  ["fleisch", "Fleisch & Fisch", /(hähnchen|hühnchen|huhn|chicken|pute|puten|turkey|rind|beef|steak|hack|ground (beef|turkey|pork|chicken)|schwein|pork|lamm|lamb|kalb|veal|ente|duck|speck|bacon|schinken|ham|wurst|würstchen|sausage|chorizo|salami|kotelett|schnitzel|roulade|filet|lachs|salmon|fisch|fish|forelle|trout|kabeljau|cod|seelachs|thunfisch|tuna|garnele|shrimp|prawn|muschel|mussel|tilapia|dorade|wings|ribs|rippchen|gyros|leberkäse|frikadelle|meatball)/i],
  ["obst", "Obst & Gemüse", /(zwiebel|onion|pastinake|parsnip|suppengrün|suppengemüse|äpfel|birne|pear|kale|grünkohl|sprouts|rosenkohl|kresse|salbei|sage|estragon|kerbel|chicor|schalotte|shallot|knoblauch|garlic|kartoffel|potato|karotte|möhre|carrot|zucchini|tomate|tomato|paprika(?!pulver| edelsüß| rosenscharf)|bell pepper|gurke|cucumber|salat|lettuce|rucola|arugula|spinat|spinach|kohl|cabbage|brokkoli|broccoli|blumenkohl|cauliflower|lauch|porree|leek|frühlingszwiebel|lauchzwiebel|scallion|green onion|pilz|champignon|mushroom|aubergine|eggplant|kürbis|pumpkin|squash|süßkartoffel|sweet potato|bohnen(?! aus der dose)|green beans|erbsen|peas|mais(?!stärke)|corn(?!starch)|fenchel|fennel|sellerie|celery|radieschen|radish|rote bete|beet|spargel|asparagus|avocado|zitrone|lemon|limette|lime|orange|apfel|apple|banane|banana|beeren|berries|mango|ananas|pineapple|ingwer|ginger|chili(?!pulver|flocken| powder| flakes)|jalape|petersilie|parsley|koriander|cilantro|basilikum|basil|schnittlauch|chives|dill|minze|mint|thymian frisch|rosmarin frisch|kräuter|herbs|feldsalat|pak choi|bok choy|edamame|okra|rhabarber)/i],
  ["kuehl", "Kühlregal", /(milch|milk|sahne|cream|schmand|crème|creme|cr me|joghurt|yogurt|yoghurt|quark|skyr|butter|margarine|käse|cheese|parmesan|mozzarella|feta|halloumi|ricotta|mascarpone|hüttenkäse|cottage|frischkäse|gouda|cheddar|\bei\b|\beier\b|\beggs?\b|tofu|tempeh|eiweiß|eigelb|pesto|hummus|teig|dough|tortilla|wrap|gnocchi|maultasche|tortellini|ravioli|frische pasta)/i],
  ["brot", "Brot & Backwaren", /(brot|bread|brötchen|bun|toast|baguette|ciabatta|pita|naan|semmelbrösel|paniermehl|breadcrumbs|panko)/i],
  ["trocken", "Nudeln, Reis & Konserven", /(reis|rice|nudel|pasta|spaghetti|spätzle|fettuccine|conchiglie|farfalle|rigatoni|orzo|penne|fusilli|linguine|tagliatelle|lasagne|couscous|bulgur|quinoa|linsen|lentil|kichererbse|chickpea|bohnen|beans|haferflocken|oats|mehl|flour|stärke|starch|zucker|sugar|honig|honey|dose|can|konserve|passata|stückige tomaten|tomatenmark|tomato paste|kokosmilch|coconut milk|brühe|broth|stock|bouillon|nüsse|nuts|mandel|almond|cashew|erdnuss|peanut|pinienkerne|sesam|sesame|kerne|seeds|rosinen|backpulver|baking)/i],
  ["gewuerz", "Gewürze, Öl & Saucen", /(salz|salt|miso|gochujang|tamari|tabasco|majoran|zaatar|piment|pfeffer|pepper|öl|oil|essig|vinegar|balsamico|soja|soy|senf|mustard|ketchup|mayonnaise|mayo|sauce|soße|sriracha|sambal|gewürz|seasoning|spice|paprikapulver|paprika edelsüß|smoked paprika|curry|kreuzkümmel|cumin|zimt|cinnamon|muskat|nutmeg|oregano|thymian|thyme|rosmarin|rosemary|lorbeer|bay lea|kurkuma|turmeric|chilipulver|chili powder|chili flakes|chiliflocken|cayenne|knoblauchpulver|garlic powder|onion powder|zwiebelpulver|vanille|worcestershire|harissa|currypaste|curry paste|fischsauce|fish sauce|sirup|syrup)/i],
];
const AISLE_OTHER = ["sonst", "Sonstiges"];

function aisleOf(name) {
  const n = String(name || "");
  for (const [id, label, re] of AISLES) if (re.test(n)) return [id, label];
  return AISLE_OTHER;
}
const AISLE_ORDER = ["obst", "fleisch", "kuehl", "brot", "trocken", "gewuerz", "tk", "sonst"];
