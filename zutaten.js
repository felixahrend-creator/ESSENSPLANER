/* Zutaten für die Einkaufsliste aufräumen.
   1. cleanIngredients(): Zutatenlisten der Quellen bereinigen. Manche Seiten liefern ganze Blöcke
      ("Orange sauce 1 tablespoon … 1 tablespoon …") und danach dieselben Zutaten noch einmal einzeln.
      Doppelte Blöcke fliegen raus, echte Sammelzeilen werden zerlegt, Hinweise ("Note: …") verschwinden.
   2. shopEntry(): Zutatentext -> deutscher Einkaufsname. "fresh ginger", "ginger, paste" -> "Ingwer".
      Nur wenn alle übrigen Wörter bekannte Beiwörter sind (STOP), sonst bleibt der Originalname stehen.
      So wird aus unbekannter "cashew milk" nicht versehentlich "Milch".
   3. addToShop() / shopAmount(): Mengen zusammenzählen und so runden, wie man einkauft.
   Läuft beim Laden in der App, gilt also auch für alle künftig gesammelten Rezepte. */
"use strict";

// ------------------------------------------------------------------ Wörterbuch

/* Abschnitt: [Abteilung (aisles.js), frisch, Vorratszutat, Zeilen]. Eine Zeile:
   Einzahl~Mehrzahl ; Art ; Gramm pro Stück bzw. pro Dose | weitere Schreibweisen
   Art: s = Stück, g = Gewicht, h = frisches Kraut (Bund), w = Gewürz (Löffel), l = flüssig/Paste, d = Dose, - = Einheit der Quelle
   Einzahl/Mehrzahl-Endungen werden beim Vergleich ignoriert (stem). ! am Zeilenanfang = lange haltbar trotz frischem Abschnitt. */
const SHOP_DICT = [
  ["obst", true, false, `
!Zwiebel~Zwiebeln;s;100|onion,yellow onion,brown onion,white onion,spanish onion,sweet onion,vidalia onion,gemüsezwiebel,weiße zwiebel,gelbe zwiebel,speisezwiebel,küchenzwiebel,cooking onion,pearl onion,unit onion
!Rote Zwiebel~Rote Zwiebeln;s;100|red onion
!Schalotte~Schalotten;s;40|shallot,eschalot
Frühlingszwiebel~Frühlingszwiebeln;s;15|green onion,scallion,spring onion,lauchzwiebel,salad onion,green onion stalk
!Knoblauchzehe~Knoblauchzehen;s;5|garlic,garlic clove,garlic glove,garlic paste,knoblauch,knoblauchpaste,crushed garlic,garlic power clove,smoked garlic clove
!Ingwer;g;30|ginger,ginger root,gingerroot,ginger paste,ingwerknolle,ingwerwurzel,ingwerpaste,root ginger,stem ginger
!Knoblauch-Ingwer-Paste;l|ginger garlic paste,garlic ginger paste
!Galgant;g;30|galangal
!Möhre~Möhren;s;100|carrot,karotte,mohrrübe,baby carrot,matchstick carrot,bundmöhre,baby möhre,fingermöhre
!Kartoffel~Kartoffeln;g;150|potato,russet potato,red potato,yukon gold potato,gold potato,yellow potato,white potato,baby potato,new potato,fingerling potato,mini potato,baby new potato,maris piper potato,ofenkartoffel,festk kartoffel,vorw festk kartoffel,mehligk kartoffel,mehlige kartoffel,drillinge,neue kartoffel,rote kartoffel,kartoffelwürfel,waxy potato,floury potato,idaho potato,charlotte potato,king edward potato,baking potato,babykartoffel,russet
!Süßkartoffel~Süßkartoffeln;g;300|sweet potato,süsskartoffel,yam,kumara
Tomate~Tomaten;s;100|tomato,roma tomato,plum tomato,vine tomato,beefsteak tomato,campari tomato,heirloom tomato,strauchtomate,fleischtomate,rispentomate,tomato on the vine,romatomaten,gelbe tomate,beef tomato
Kirschtomaten;g;15|cherry tomato,grape tomato,cocktailtomate,rote kirschtomate,cherrytomate,baby plum tomato,bunte kirschtomate,datteltomate
Rote Paprika;s;160|red bell pepper,red pepper,rote paprikaschote,red capsicum,rote spitzpaprika,sweet red pepper,romano pepper,spitzpaprika,pointed red pepper,mini paprikaschote rot,rote mini paprikaschote
Grüne Paprika;s;160|green bell pepper,green pepper,grüne paprikaschote,green capsicum
Gelbe Paprika;s;160|yellow bell pepper,yellow pepper,orange bell pepper,orange pepper,gelbe paprikaschote,yellow orange bell pepper,orange paprika,yellow capsicum,gelbe mini paprikaschote
Paprika;s;160|bell pepper,paprikaschote,paprika multicolor,capsicum,mini sweet pepper,sweet pepper,mixed pepper,bunte paprika
Poblano-Chili~Poblano-Chilis;s;120|poblano,poblano pepper,poblano chile,poblano chili,chile poblano
Jalapeño~Jalapeños;s;20|jalapeno,jalapeno pepper,jalapeno chile,jalapeno chili,jalapeno chilli,rote jalapeno chilischote,grüne jalapeno chilischote
Chilischote~Chilischoten;s;15|chili,chile,chilli,chili pepper,chile pepper,chilli pepper,rote chilischote,grüne chilischote,rote chili,grüne chili,red chili,red chilli,green chili,green chile,green chilli,serrano,serrano pepper,serrano chile,serrano chili,thai chili,thai chile,bird eye chili,bird eye chilli,bird s eye chili,bird s eye chilli,red chile,fresno pepper,red fresno pepper,fresno chile,habanero,habanero pepper,scotch bonnet,scotch bonnet pepper,peperoni,pfefferschote,grüne pfefferschote,red chili pepper,green chile pepper,green chili pepper,longhorn pepper,long green pepper,cayenne chili,peperoni mix,rote thai chilischote,mixed chilli,anaheim pepper,anaheim chile
Zucchini;s;250|courgette,yellow squash,summer squash,green zucchini
Aubergine~Auberginen;s;300|eggplant,chinese eggplant,japanese eggplant
Brokkoli;s;400|broccoli,broccoli floret,brokkoliröschen,broccoli crown,brocoli,long stemmed broccoli,purple sprouting broccoli
Bimi (wilder Brokkoli);g|bimi,bimi brokkoli,broccolini,tenderstem,tenderstem broccoli,brokkolini,broccoli rabe,wilder brokkoli
Blumenkohl;s;800|cauliflower,cauliflower floret,blumenkohlröschen
Blumenkohlreis;g|cauliflower rice,riced cauliflower
Rosenkohl;g|brussels sprout,brussel sprout,baby brussels sprout
Spinat;g|spinach,baby spinach,babyspinat,blattspinat,english spinach
Mangold;g|chard,swiss chard,rainbow chard
Rucola;g|arugula,rocket,baby arugula,rauke
Grünkohl;g|kale,tuscan kale,lacinato kale,curly kale,baby kale,cavolo nero,babygrünkohl
Gurke~Gurken;s;400|cucumber,salatgurke,english cucumber,schlangengurke,schmorgurke,persian cucumber,mini cucumber,lebanese cucumber,minigurke
Römersalat;s;250|romaine,romaine lettuce,romaine heart,römersalatherz,salatherz,little gem,little gem lettuce,cos lettuce,romana salat,romanasalat,baby gem lettuce,romaine leaf,mini romana,romana,baby gem
Eisbergsalat;s;400|iceberg,iceberg lettuce,eisberg salat
Kopfsalat;s;250|butter lettuce,boston lettuce,bibb lettuce,lettuce,lettuce leaf,butterhead lettuce,lettuce cup,salatblatt,salatblätter,green leaf lettuce,red leaf lettuce
Blattsalat;g|mixed greens,salad greens,mixed green salad,mixed salad,blattsalatmischung,salatmischung,spring mix,mesclun,pflücksalat,gemischter blattsalat,gemischte blattsalate,mixed salad leaves,salad leaves,salad mix,salat,baby greens,salad,gemischte salatblätter,frisee salat,friseesalat,baby leaf mix,lollo bionda,lollo rosso,salat mix,radicchio,radicchioblätter
Feldsalat;g|lamb s lettuce,lambs lettuce,mache
Brunnenkresse;h|watercress
Kresse;h|cress,beet kresse,grüne kresse,gartenkresse
Chicorée;s;150|chicoree,endive,belgian endive,kolben chicoree
Champignons;g;20|mushroom,button mushroom,white mushroom,cremini mushroom,cremini,crimini mushroom,baby bella mushroom,baby bella,chestnut mushroom,braune champignon,egerling,brown mushroom,cup mushroom,swiss brown mushroom,pilze,rosa champignon
Portobello-Pilz~Portobello-Pilze;s;100|portobello,portobello mushroom,portobello mushroom cap,portobello cap,riesenchampignon,portobellopilz
Shiitake-Pilze;g;15|shiitake,shiitake mushroom,shiitakepilz,vegan swap shiitake mushroom,shitake mushroom
Austernpilze;g|oyster mushroom,austernpilz
Kräuterseitlinge;g|king oyster mushroom,kräuterseitling
Pfifferlinge;g|chanterelle
Enoki-Pilze;g|enoki,enoki mushroom
Lauchstange~Lauchstangen;s;300|leek,lauch,porree,stange lauch,stange porree,stangen porree
Stange Staudensellerie~Stangen Staudensellerie;s;50|celery,celery stalk,celery stick,celery rib,staudensellerie,stangensellerie,sellerie,rib celery,stick celery
!Knollensellerie;s;800|celeriac,celery root,sellerieknolle
!Fenchelknolle~Fenchelknollen;s;300|fennel,fennel bulb,fenchel,knolle fenchel,knollen fenchel
Spargel;g;30|asparagus,asparagus spear,grüner spargel,weißer spargel
!Kürbis;g;1000|pumpkin,squash,butternut squash,butternut,butternusskürbis,butternut kürbis,butterkürbis,hokkaido,hokkaido kürbis,hokkaidokürbis,kürbisfruchtfleisch,acorn squash,kabocha
Spaghettikürbis;s;1200|spaghetti squash
!Weißkohl;s;1200|cabbage,green cabbage,white cabbage,head cabbage,weisskohl,sliced cabbage
!Rotkohl;s;1000|red cabbage,purple cabbage,rotkraut,blaukraut
Spitzkohl;s;800|pointed cabbage,sweetheart cabbage,hispi cabbage
Chinakohl;s;800|napa cabbage,chinese cabbage,nappa cabbage,chinese leaf
Wirsing;s;1000|savoy cabbage,wirsingkohl
Pak Choi;s;150|bok choys,bok choy,baby bok choy,pak choy,bok choi,pakchoi
Krautsalat-Mix;g|coleslaw mix,broccoli slaw,cabbage slaw,shredded coleslaw,cabbage blend,cabbage mix,slaw mix,slaw,coleslaw,shredded cabbage mix
!Rote Bete;s;150|beet,beetroot,rote beete,red beet
!Pastinake~Pastinaken;s;120|parsnip
!Petersilienwurzel~Petersilienwurzeln;s;100|parsley root
!Steckrübe~Steckrüben;s;500|rutabaga,swede,turnip
!Suppengrün;-|suppengemüse,soup vegetable
Kohlrabi;s;300|kohlrabies
Radieschen;s;15|radish,red radish
Rettich;s;300|daikon,daikon radish,white radish,mooli
Topinambur;g|jerusalem artichoke,sunchoke
Zuckerschoten;g|sugar snap pea,snap pea,snow pea,sugar snap,mangetout,mange tout,zuckererbsen
Grüne Bohnen;g|green bean,buschbohne,french bean,string bean,prinzessbohne,stangenbohne,schneidebohne,brechbohne,haricot vert,runner bean
Wachsbohnen;g|wax bean
Maiskolben;s;250|corn on the cob,corn cob,ear corn,ears corn,corn ear,corn on cob,kolben mais,sweetcorn cob
Sojasprossen;g|bean sprout,beansprout,mungbohnensprosse,mung bean sprout,sprossen
Okra;g|okraschoten
Artischocke~Artischocken;s;200|artichoke
Tomatillos;g;50|tomatillo
Jicama;s;400|yam bean
Yuca (Maniok);g;400|yucca,yuca,cassava,maniok
Kochbanane~Kochbananen;s;200|plantain
Nopales (Kaktus);g|nopal,nopales,cactus
Avocado~Avocados;s;150|haas avocado,hass avocado,mashed avocado
Zitrone~Zitronen;s;100|lemon,lemon wedge,lemon slice,lemon zest,lemon rind,lemon peel,lemon peel or zest,zitronenschale,zitronenabrieb,zitronenschnitz,zitronenspalte,zitronenscheibe,bio zitrone
Limette~Limetten;s;70|lime,lime wedge,lime slice,lime zest,lime rind,key lime,limettenschale,limettenabrieb,bio limette,limettenspalte
Orange~Orangen;s;200|navel orange,orange zest,orange peel,orangenschale,bio orange,orangenabrieb,orange slice,juice from orange
Mandarine~Mandarinen;s;80|mandarin,clementine,tangerine
Apfel~Äpfel;s;180|apple,granny smith apple,granny smith,green apple,gala apple,fuji apple,honeycrisp apple,eating apple,seasonal apple
Birne~Birnen;s;150|pear,asian pear,nashi
Banane~Bananen;s;120|banana
Mango~Mangos;s;300|mangoes
Ananas;g;1000|pineapple,pineapple chunk,ananasstück,pineapple ring,pineapple tidbit
Pfirsich~Pfirsiche;s;150|peach
Nektarine~Nektarinen;s;150|nectarine
Pflaume~Pflaumen;s;40|plum
Aprikose~Aprikosen;s;45|apricot
Weintrauben;g|grape,trauben,red grape,rote weintrauben,helle weintrauben
Granatapfel~Granatäpfel;s;250|pomegranate,pomegranate seed,pomegranate aril,granatapfelkerne,pomegranate seeds
Kiwi~Kiwis;s;80|kiwifruit,kiwi fruit
Papaya;s;400|green papaya
Wassermelone;g|watermelon
Erdbeeren;g|strawberry
Heidelbeeren;g|blueberry,blaubeeren
Himbeeren;g|raspberry
Beerenmischung;g|mixed berry,berry
Petersilie;h|parsley,flat leaf parsley,italian parsley,curly parsley,glatte petersilie,krause petersilie,petersilie glatt,parsley leaf,flatleaf parsley,flat leaf or curly parsley,flat parsley,blattpetersilie
Koriander;h|cilantro,coriander,coriander leaf,cilantro leaf,koriandergrün,corianderleaf,fresh coriander,cilantro stem,coriander stem,korianderblättchen,micro coriander
Basilikum;h|basil,basil leaf,basilikumblätter,italian basil
Thai-Basilikum;h|thai basil,thai basilikum,holy basil
Schnittlauch;h|chive,schnittlauchröllchen,schnittlauchhalme,asiatischer schnittlauch,chinese chive,garlic chive
Dill;h|dill weed,dillspitzen,dil,dillweed
Minze;h|mint,mint leaf,minzblätter,peppermint
Rosmarin;h|rosemary,rosmarinnadel,rosmarinzweig
Thymian;h|thyme,thyme leaf,thymianzweig,thymianblättchen
Salbei;h|sage,sage leaf,salbeiblätter
Oregano;h|mexican oregano,oregano leaf,greek oregano
Majoran;h|marjoram
Estragon;h|tarragon
Kerbel;h|chervil
Liebstöckel;h|lovage
Gemischte Kräuter;h|mixed herb,herb,kräuter,garden herb,kräutermischung
Epazote;h|epazote leaf
Zitronengras;s;20|lemongrass,lemon grass,lemongrass stalk,stangen zitronengras
Curryblätter;-|curry leaf
Limettenblätter;s;1|kaffir lime leaf,lime leaf,makrut lime leaf
`],
  ["fleisch", true, false, `
Hähnchenbrustfilet;g;180|chicken breast,chicken breast fillet,hähnchenbrust,hähnchenfilet,hühnerbrust,hühnerbrustfilet,chicken cutlet,chicken tender,chicken breast tender,chicken tenderloin,hähncheninnenfilet,hähncheninnenbrustfilet,hähnchenschnitzel,chicken fillet,chicken breast cutlet,hähnchen brustfilet,chicken breast half,white chicken meat,hähnchenbrustwürfel,chicken mini breast fillet,chicken breast meat,doppelte hähnchenfilets
Hähnchengeschnetzeltes;g|hähnchenbruststreifen,chicken strip,chicken stir fry strip,diced chicken breast,chopped chicken breast
Hähnchenschenkel;g;150|chicken thigh,chicken leg,hähnchenkeule,hähnchenoberkeule,hähnchenunterkeule,hähnchenoberschenkel,chicken thigh fillet,drumstick,chicken drumstick,hühnerkeule,hähnchenschenkelfilet,hähnchenoberkeulenfilet,chicken leg quarter,chicken thigh cutlet,hähnchendrumstick
Hähnchenflügel;g;90|chicken wing,wing,chicken wingette
Hähnchenfleisch;g;180|chicken,hähnchen,huhn,chicken meat,chicken piece,hühnchen,hühnerfleisch,chicken chunk
Ganzes Hähnchen~Ganze Hähnchen;s;1300|whole chicken,bauernhähnchen,poularde,maispoularde,brathähnchen,suppenhuhn,roasting chicken
Gegartes Hähnchen;g;180|rotisserie chicken,cooked chicken,cooked chicken breast,grilled chicken,grilled chicken breast,rotisserie chicken meat,leftover chicken,shredded chicken,roast chicken,rotisserie white chicken meat,poached chicken,cooked shredded chicken,deli rotisserie chicken,cooked chicken slice,slow cooked chicken
Grillhähnchen;s;1000|whole rotisserie chicken
Hähnchenhackfleisch;g|ground chicken,chicken mince,minced chicken,geflügelhackfleisch,hähnchenhack,hackfleischzubereitung aus hähnchen
Putenbrust;g;180|turkey breast,putenbrustfilet,putenfilet,turkey breast meat,turkey tenderloin,putenschnitzel,turkey cutlet,turkey breast fillet,turkey steak,truthahnbrust
Putenhackfleisch;g|ground turkey,turkey mince,minced turkey,putenhack,ground turkey breast,turkey meat,mince turkey
Putenfleisch;g|turkey,pute,cooked turkey,putenleber,roast turkey
Putenbrust-Aufschnitt;g;20|turkey lunch meat,deli turkey,sliced turkey,geräucherte putenbrust,geräuchertes putenbrustfilet,deli turkey breast,turkey ham
Putenbacon;g;15|turkey bacon
Entenbrust;g;300|duck breast,entenbrustfilet,duck,ente
Entenkeule~Entenkeulen;s;300|duck leg,confit duck leg
Rinderhackfleisch;g|ground beef,beef mince,minced beef,rinderhack,lean ground beef,ground chuck,ground sirloin,hackfleischzubereitung vom weiderind,rinderhackfleischzubereitung,hackfleisch vom rind,beefsteakhack,hamburger meat,beef,ground round,steak mince,beefsteakhackfleisch,lean beef mince
Gemischtes Hackfleisch;g|hackfleisch,hack,gemischte hackfleischzubereitung,ground meat,mince,minced meat,gemischtes hack,faschiertes,hackfleisch halb und halb,gemischtes hack von rind und schwein,beef and pork mince
Schweinehackfleisch;g|ground pork,pork mince,minced pork,schweinehack,schweinemett,mett
Lammhackfleisch;g|ground lamb,lamb mince,minced lamb,lammhack
Bisonhackfleisch;g|ground bison,bison
Veganes Hack;g|plant based mince,soja hackfleisch,vegan mince,sojagranulat,plant based ground beef,vegetarian mince
Rindersteak;g;200|steak,beef steak,sirloin steak,sirloin,flank steak,skirt steak,ribeye,ribeye steak,rib eye steak,rib eye,strip steak,new york strip,new york strip steak,rump steak,rumpsteak,hüftsteak,rinderhüftsteak,rinderhüfte,flat iron steak,hanger steak,striploin,striploin steak,top sirloin,top sirloin steak,entrecote,hüftsteak vom weiderind,beefsteak,bavette,bavette steak,top round steak,round steak,london broil,rinder huftsteak,scotch fillet,porterhouse steak,t bone steak,carne asada,flap steak,flanksteak,ranch steak,beef sirloin steak,beef fillet steak,bavette steaks
Rinderfilet;g;180|beef tenderloin,filet mignon,beef fillet,rinderfiletsteak,fillet steak,tenderloin steak,beef eye fillet
Rindergulasch;g|stewing beef,stew beef,beef stew meat,beef chunk,diced beef,gulasch,gulaschfleisch,braising steak,braising beef,stew meat,stewing steak,beef stew,cubed beef
Rinderschmorbraten;g|chuck roast,beef chuck,beef chuck roast,chuck steak,beef brisket,brisket,rinderschulter,rinderbraten,pot roast,beef roast,schmorfleisch,rinderbrust,beef shin,beef shank,chuck,gravy beef,rinderkeule,bottom round roast,rump roast
Rinderbeinscheibe~Rinderbeinscheiben;s;350|beinscheibe
Rinderrippchen;g|beef short rib,short rib,beef rib
Rindfleisch;g|beef strip,rinderstreifen,rinderstreifen,suppenfleisch,rindfleischstreifen,shaved beef,beef sirloin,rindergeschnetzeltes,rouladen fleisch,flank
Roastbeef;g|roast beef,rinderlende
Suppenknochen;g|beef bone,fleischknochen,soup bone
Kalbsfilet;g|veal fillet
Kalbsschnitzel;g;150|veal cutlet,veal,kalbfleisch
Schweinefilet;g;400|pork tenderloin,pork fillet,schweinelende
Schweinemedaillons;g;80|schweinefiletmedaillon,schweinemedaillon,pork medallion
Schweineschnitzel;g;150|pork cutlet,pork schnitzel,pork loin cutlet,schweinelachssteak,schweinesteak,pork steak,schnitzel
Schweinekotelett~Schweinekoteletts;g;200|pork chop,kotelett,pork loin chop,schweinekotelette
Schweinerücken;g|pork loin,pork loin roast,pork sirloin,schweinelachs
Schweineschulter;g|pork shoulder,pork butt,boston butt,schweinenacken,pork shoulder butt,schweinebraten,pork neck,pork roast,pork shoulder roast,boston butt pork
Schweinebauch;g|pork belly,krustenbraten,schweinekrustenbraten,schweine krustenbraten
Schweinefleisch;g|pork,schweinegulasch,schweinefleischstreifen mariniert,schweinenackensteak,diced pork,pork strip,schweinegeschnetzeltes,schweinefleischstreifen,pork meat,pork stew meat
Pulled Pork;g|pork carnitas,carnitas,pulled pork meat
Spareribs;g|pork rib,baby back rib,rippchen,rib,back rib
Kasseler;g|kassler,kasselernacken,kasselerkotelett
Lammkotelett~Lammkoteletts;g;90|lamb chop,lamb cutlet,lammstielkotelett,lamb loin chop
Lammkeule;g|lamb leg,leg of lamb,leg lamb,lamb roasting joint
Lammfleisch;g|lamb,lamb shoulder,lammschulter,lammfilet,lammrückenfilet,lamb stew meat,diced lamb,lamb shank,lammrücken,lammgulasch,lammkarree
Bacon;g;15|streaky bacon,center cut bacon,frühstücksspeck,bacon strip,bacon rasher,smoked bacon,cooked bacon,bacon bit,smoked streaky bacon
Speckwürfel;g|pancetta,speck,schinkenspeck,schinkenwürfel,bacon lardon,lardon,guanciale,bauchspeck,panchetta,diced pancetta
Kochschinken;g;20|ham,cooked ham,gekochter schinken,schinken,ham steak,deli ham,hinterschinken
Rohschinken;g;15|prosciutto,parma ham,parmaschinken,serrano ham,serranoschinken,serrano schinken,lachsschinken,roher schinken,capicola
Salami;g;10|genoa salami,italienische salami,pepperoni,turkey pepperoni
Chorizo;g;80|mexican chorizo,spanish chorizo,chorizo sausage,pork chorizo,fresh chorizo
Bratwurst~Bratwürste;g;100|sausage,pork sausage,italian sausage,mild italian sausage,hot italian sausage,sweet italian sausage,grobe bratwurst,salsicce,salsiccia,italian sausage link,sausage link,sausage meat,breakfast sausage,ground sausage,spicy italian sausage,italian pork sausage
Geflügelbratwurst~Geflügelbratwürste;g;100|chicken sausage,turkey sausage,italian chicken sausage,italian turkey sausage,smoked chicken sausage
Räucherwurst;g;100|smoked sausage,kielbasa,andouille,andouille sausage,smoked turkey sausage,krakauer,mettwurst,polish sausage,cabanossi,chicken andouille sausage,kielbasa sausage,smoked andouille sausage
Lachsfilet;g;125|salmon,salmon fillet,lachs,norwegisches lachsfilet,wild salmon,salmon filet,center cut salmon,atlantic salmon,sockeye salmon,side salmon
Räucherlachs;g|smoked salmon,lox,graved lachs
Räucherforelle;g|geräuchertes forellenfilet,geräucherte forelle,smoked trout,smoked mackerel
Zanderfilet~Zanderfilets;g;150|zander
Chinesische Wurst (Lap Cheong);g|lap cheong,chinese sausage
Kabeljaufilet;g;125|cod,cod fillet,kabeljau,dorsch,dorschfilet,cod loin,cod filet,cod fish
Seelachsfilet;g;125|pollock,seelachs,pollack,alaska seelachs
Weißes Fischfilet;g;125|white fish,white fish fillet,fish fillet,fischfilet,fish,firm white fish,firm white fish fillet,halibut,halibut fillet,haddock,haddock fillet,heilbutt,mahi mahi,snapper,red snapper,sea bass,seabass,sea bass fillet,basa,hake,seehecht,rotbarschfilet,weiße fischfilet,barramundi,flounder,sole,swordfish
Tilapiafilet;g;125|tilapia,tilapia fillet,buntbarsch tilapia filet,buntbarsch
Forelle~Forellen;g;250|trout,forellenfilet,wild trout,trout fillet,lachsforelle
Thunfischsteak~Thunfischsteaks;g;150|tuna steak,thunfischfilet,ahi tuna,sushi grade tuna
Garnelen;g;20|shrimp,prawn,jumbo shrimp,king prawn,tiger prawn,riesengarnele,großgarnele,jumbo prawn,shrimps,garnelen ohne schale,cooked shrimp,cooked prawn,raw prawn,gambas,scampi,tiger shrimp
Jakobsmuscheln;g;30|scallop,sea scallop,bay scallop,jakobsmuschel
Miesmuscheln;g|mussel,muscheln
Venusmuscheln;g|clam,littleneck clam
Tintenfisch;g|squid,calamari,tintenfischtube,calamari ring
Krabbenfleisch;g|crab meat,crabmeat,crab,lump crab meat,nordseekrabbe,lump crabmeat
`],
  ["kuehl", true, false, `
Ei~Eier;s;60|egg,eggs,hard boiled egg,boiled egg,whole egg,hartgekochtes ei,hartgekochte eier,fried egg,hard boiled eggs,boiled eggs,whole eggs,free range egg,free range eggs,hühnerei
Eiweiß (von Eiern);s;33|egg white,eiweiß,eiklar,liquid egg white
Eigelb;s;20|egg yolk,yolk,eidotter
Milch;l|milk,whole milk,skim milk,kuhmilch,semi skimmed milk,low fat milk,1 milk,2 milk,skimmed milk,vollmilch,full cream milk
Buttermilch;l|buttermilk
Sahne;l|cream,heavy cream,whipping cream,heavy whipping cream,schlagsahne,double cream,single cream,kochsahne,thickened cream,light cream,sahne zum kochen,cooking cream,half and half,kochsahne leicht,süße sahne,table cream
Saure Sahne;g|sour cream,sauerrahm,light sour cream,mexican crema,mexican cream,crema,crema mexicana,crema fresca,soured cream,smoky red pepper crema,avocado crema
Schmand;g|
Crème fraîche;g|creme fraiche,cr me fra che
Joghurt;g|yogurt,yoghurt,naturjoghurt,plain yogurt,plain yoghurt,natural yogurt,natural yoghurt,sahnejoghurt,vollmilchjoghurt,vollmilch joghurt,magermilchjoghurt,rahmjoghurt,curd,whole milk yogurt,greek style natural yoghurt
Griechischer Joghurt;g|greek yogurt,greek yoghurt,griechischer sahnejoghurt,plain greek yogurt,fage greek yogurt,greek style yogurt
Skyr;g|
Quark;g|magerquark,speisequark,sahnequark
Butter;g|unsalted butter,salted butter,stick butter,plant based butter
Margarine;g|pflanzliche margarine,vegan butter
Butter oder Margarine;g|
Butterschmalz;g|ghee,clarified butter
Schmalz;g|lard,pork lard,schweineschmalz,pork dripping,beef dripping
Frischkäse;g|cream cheese,philadelphia,neufchatel cheese,kräuterfrischkäse,soft cheese,doppelrahm frischkäse
Hüttenkäse;g|cottage cheese,körniger frischkäse
Ricotta;g|ricotta cheese
Mascarpone;g|mascarpone cheese
Mozzarella;g;125|mozzarella cheese,mozzarella pearl,büffelmozzarella,fresh mozzarella,mozzarella ball,bocconcini,part skim mozzarella,mini mozzarellakugel,mozzarella käse,buffalo mozzarella,low moisture mozzarella,skim mozzarella
Burrata;g;125|
Feta;g|feta cheese,hirtenkäse,schafskäse,feta crumble,hirtenkäse leicht,schafkäse,greek style salad cheese,salad cheese
Halloumi;g|halloumi cheese,grillkäse,haloumi
Parmesan;g|parmesan cheese,parmigiano reggiano,parmigiano,grana padano,pecorino,pecorino romano,pecorino romano cheese,hartkäse,parmigiano reggiano cheese,parmesan or pecorino,vegetarischer hartkäse,hartkäse ital art,pecorino cheese,parmesan rind,hartkäse geraspelt,parmesan d o p,romano cheese,hard italian style cheese,italian style hard cheese,italian hard cheese,grated hard italian style cheese
Cheddar;g|cheddar cheese,sharp cheddar,sharp cheddar cheese,cheddarkäse,mild cheddar,white cheddar,extra sharp cheddar,extra sharp cheddar cheese,mature cheddar,white cheddar cheese,cheddar jack,cheddar jack blend,cheddar jack cheese,mature cheddar cheese,cheddar cheese mix
Gouda;g|goudakäse,junger gouda,gouda cheese,gereifter gouda,maasdamer käse,edamer,edamer käse,edamer aufschnitt,havarti,havarti cheese
Geriebener Käse;g|shredded cheese,mexican cheese,mexican cheese blend,mexican blend cheese,grated cheese,cheese,käse,streukäse,colby jack cheese,colby jack,shredded mexican cheese,gratinkäse,cheese blend,pizza cheese,tasty cheese,cheese slice,american cheese,fiesta blend cheese,jack cheese,shredded mexican cheese blend,reibekäse,mexican style 4 cheese blend,3 pepper blend cheese,mexican blend shredded cheese,mexican blend,melting cheese,melty cheese,käse mix,mixed shredded cheese,colby jack shredded cheese blend,mozzarella cheddar mix,mozzarella and cheddar mix,mexican 4 cheese blend,colby cheese,colby,marble cheddar cheese,southwest cheese
Bergkäse;g|gruyere,gruyere cheese,gruyère,emmentaler,emmentaler käse,swiss cheese,swiss,greyerzer käse,gruyère käse,provolone,provolone cheese,fontina,fontina cheese,raclette käse,provolone käse,raclette
Monterey-Jack-Käse (oder junger Gouda);g|monterey jack,monterey jack cheese,pepper jack,pepper jack cheese,oaxaca cheese,queso oaxaca,queso quesadilla,oaxacan cheese,quesillo,monterrey jack,monterrey jack cheese,queso blanco
Cotija (oder Feta);g|cotija,cotija cheese,cotija queso,queso fresco,queso cotija,queso fresco cheese
Ziegenkäse;g|goat cheese,ziegenfrischkäse,ziegenweichkäse,goat cheese crumble,goat s cheese,goats cheese
Blauschimmelkäse;g|blue cheese,gorgonzola,blue cheese crumble,roquefort,stilton
Paneer;g|paneer cheese
Tofu;g|extra firm tofu,firm tofu,silken tofu,soft tofu,naturtofu,räuchertofu,smoked tofu,medium firm tofu
Tempeh;g|
Seitan;g|
Pesto;g|basil pesto,basilikumpesto,basilikumpaste,pesto sauce,grünes pesto,basil pesto with cashew nut
Tomatenpesto;g|pesto rosso,sun dried tomato pesto,rotes pesto,sun dried tomato paste
Hummus;g|
Röstzwiebeln;g|crispy onion,fried onion,crispy fried onion,crispy shallot
Gnocchi;g|potato gnocchi,kartoffelgnocchi
Schupfnudeln;g|
Kimchi;g|napa cabbage kimchi
Sauerkraut;g|
Pizzateig;-|pizza dough
Blätterteig;-|puff pastry
Kräuterbutter;g|herb butter,garlic butter,garlic herb butter,chilibutter
Mandelmilch;l|almond milk,almondmilk,almond breeze,vanilla almond milk
Hafermilch;l|oat milk,haferdrink
Sojamilch;l|soy milk,sojadrink
Orangensaft;l|orange juice
Ananassaft;l|pineapple juice
Apfelsaft;l|apple juice
`],
  ["brot", false, false, `
Knoblauchbaguette~Knoblauchbaguettes;s;175|garlic baguette,oven ready garlic baguette,oven-ready garlic baguette,garlic bread,kräuterbaguette
Weizentortillas;s;60|flour tortilla,wheat tortilla,whole wheat tortilla,tortilla,tortilla wrap,wrap,whole wheat wrap,weizentortilla,low carb wheat tortilla,burrito size tortilla,carb balance tortilla,soft tortilla,taco tortilla,taco size tortilla,flour tortilla for burrito,flour tortilla for soft taco and fajita,flour soft tortilla bowl,tortillafladen,weizen tortilla,vollkorn tortillafladen,tortilla wraps,flour tortilla for burritos
Maistortillas;s;30|corn tortilla,maistortilla,corn tortilla wrap
Taco-Schalen;s;15|taco shell,hard taco shell,crunchy taco shell,tostada,tostada shell,tacoschalen,corn taco shell,stand n stuff taco shell,hard corn tostada,tacoshell,tostada shells
Tortillachips;g|tortilla chip,corn chip,nacho chip,tortilla strip,nachos,blue corn tortilla chip,tacochips,tortilla chips natural
Fladenbrot~Fladenbrote;s;250|flatbread,pita,pita bread,pitabrot,mini fladenbrot,pita brot,turkish bread,pita pocket,lavash,lavash bread,wheat lavash bread,pitta,tortilla brot,wholemeal pitta
Naan-Brot~Naan-Brote;s;120|naan,naan bread,wheat naan,wheat naan bread,garlic naan
Toastbrot;-|toast,sandwich bread,white bread,bread,whole wheat bread,bread slice,brot,whole grain bread,weißbrot
Vollkornbrot;-|rye bread,wholegrain bread
Sauerteigbrot;-|sourdough,sourdough bread,sourdough toast,toasted sourdough bread,crusty bread,toasted italian bread
Baguette;-|french bread,italian bread,crusty baguette,garlic bread,whole wheat french bread,demi baguette
Ciabatta;-|ciabattabrötchen,ciabatta roll,ciabatta bread
Brötchen;s;60|bread roll,semmel,dinner roll,roll,hoagie roll,sub roll,bolillo,bolillo roll,telera roll,vollkornbaguettebrötchen,crusty hoagie roll,wholemeal bun
Bagel~Bagels;s;90|
Cornflakes;g|corn flake
Burgerbrötchen;s;70|burger bun,hamburger bun,brioche bun,brioche burger bun,bun,whole grain bun,brioche hamburger bun,mini brioche hamburger bun,vegane brioche burger bun,slider bun,hamburgerbrötchen,burger brötchen,potato bun
Paniermehl;g|breadcrumb,bread crumb,semmelbrösel,italian breadcrumb,seasoned breadcrumb,dry breadcrumb,whole wheat breadcrumb,dried breadcrumb,italian bread crumb,seasoned bread crumb,seasoned whole wheat breadcrumb
Panko;g|panko breadcrumb,pankomehl,panko bread crumb,panko crumb,seasoned panko,wheat panko,panko paniermehl
`],
  ["trocken", false, true, `
Reis;g|rice,white rice,long grain rice,long grain white rice,langkornreis,parboiled reis,cooked rice,cooked white rice,steamed rice,medium grain rice,short grain rice,calrose rice,gegarter reis,mexican rice
Basmatireis;g|basmati,basmati rice,white basmati rice,cooked basmati rice,gegarter basmatireis,brown basmati rice,steamed basmati rice,basmati reis,basmati and wild rice
Jasminreis;g|jasmine rice,duftreis,cooked jasmine rice,white jasmine rice,thailändischer duftreis
Naturreis;g|brown rice,cooked brown rice,vollkornreis,long grain brown rice,short grain brown rice,brown rice and jasmine rice,instant brown rice
Risottoreis;g|arborio rice,risotto rice,arborio
Wildreis;g|wild rice,black rice,wild rice blend,langkorn wildreis mischung,wild mixed rice,cooked wild mixed rice
Sushireis;g|sushi rice
Quinoa;g|cooked quinoa,quinoa tricolor,white quinoa,tri color quinoa
Couscous;g|pearl couscous,israeli couscous,perlencouscous,pearled couscous,giant couscous
Bulgur;g|bulgur wheat,bulghur,dry bulgur
Graupen;g|barley,pearl barley,pearled barley,perlgraupen
Farro (oder Dinkel);g|farro,dinkelkörner,spelt
Polenta;g|cornmeal,corn meal,maisgrieß,grits,maismehl
Grieß;g|semolina,hartweizengrieß,hartweizen grieß
Nudeln;g|pasta,short pasta,vollkornnudel,whole wheat pasta,dried pasta,dry pasta,cooked pasta,protein pasta,elbow pasta,small pasta
Spaghetti;g|spaghettini,angel hair pasta,angel hair,spaghetti nudel,whole wheat spaghetti,thin spaghetti,capellini,spaghetti pasta
Penne;g|penne pasta,ziti,penne rigate,whole wheat penne,whole wheat penne pasta,penne nudel
Fusilli;g|rotini,rotini pasta,cavatappi,cavatappi pasta,fusilli pasta,casarecce,wholewheat fusilli
Rigatoni;g|rigatoni pasta
Farfalle;g|bow tie pasta,farfalle pasta,bowtie pasta
Linguine;g|linguine pasta,linguini
Tagliatelle;g|pappardelle,bandnudeln,egg pasta,pappardelle pasta
Fettuccine;g|fettuccini,fettuccine pasta
Makkaroni;g|macaroni,elbow macaroni,elbow noodle,elbow,kurze makkaroni,macaroni pasta
Muschelnudeln;g|conchiglie,pasta shell,shell pasta,small shell,jumbo pasta shell,medium shell,jumbo shell
Orzo;g|orzo pasta,orzo nudeln,kritharaki,risoni
Orecchiette;g|orecchiette nudel
Lasagneplatten;g|lasagna noodle,lasagne sheet,lasagna sheet,lasagneplatte,lasagna,lasagne noodle,lasagne sheets
Eiernudeln;g|egg noodle,wide egg noodle,mie nudel,mienudel,chow mein noodle,lo mein noodle,medium egg noodle
Spätzle;g|eierspätzle
Ramen-Nudeln;g|ramen,ramen noodle,instant ramen,wheat noodle,instant noodle,chinese noodle
Udon-Nudeln;g|udon,udon noodle
Soba-Nudeln;g|soba,soba noodle,buckwheat noodle
Reisnudeln;g|rice noodle,rice vermicelli,vermicelli,reisbandnudel,brown rice noodle,flat brown rice noodle,flat rice noodle,vermicelli noodle,rice stick noodle,rice vermicelli noodle,pad thai noodle,vermicelli rice noodle,rice stick
Glasnudeln;g|glass noodle,cellophane noodle,sweet potato noodle,mung bean noodle,mung bean vermicelli
Shirataki-Nudeln;g|shirataki,shirataki noodle,tofu shirataki noodle,konjak nudel,konjac noodle
Haferflocken;g|oat,rolled oat,oats,old fashioned oat,quick oat,oatmeal
Rote Linsen;g|red lentil,split red lentil,masoor dal,red split lentil
Linsen;g|lentil,brown lentil,green lentil,braune linse,berglinse,beluga linse,puy lentil,black lentil,french lentil,tellerlinse
`],
  ["trocken", false, false, `
Stückige Tomaten;d;400|diced tomato,canned diced tomato,crushed tomato,chopped tomato,gehackte tomaten,canned tomato,tinned tomato,fire roasted tomato,fire roasted diced tomato,petite diced tomato,tomatenpolpa,geschälte tomaten,san marzano tomato,whole tomato,pizzatomaten,dosentomaten,canned crushed tomato,tinned chopped tomato,whole peeled tomato,stewed tomato,rotel,rotel tomato,canned chopped tomato,peeled tomato,crushed canned tomato,cherry tomato can,tomato with green chili,tomato with green chile,tomato and green chili,tomato and green chile,rotel tomato with green chili,finely chopped tomatoes with onion and garlic,tomato with onion and garlic,ro tel diced tomato and green chile,döschen geschälte tomaten,gehackte tomaten mit knoblauch und zwiebeln,gewürfelte tomaten,gewürfelte tomaten mit basilikum,tomato with chile,tomato with chili
Passierte Tomaten;l|tomato sauce,passata,tomato puree,tomato passata,tomatensugo,canned tomato sauce,strained tomato,can tomato sauce,tomatensauce,carton tomato passata,tomato sugo,sugo
Tomatenmark;l|tomato paste
Marinara-Sauce;l|marinara,marinara sauce,pasta sauce,spaghetti sauce,pizza sauce,pizza or marinara sauce,tomato pasta sauce
Tomatensaft;l|tomato juice,clamato
Kokosmilch;d;400|coconut milk,lite coconut milk,light coconut milk,full fat coconut milk,coconut cream,kokoscreme,canned coconut milk,reduced fat coconut milk,kokosnussmilch
Kidneybohnen;d;250|kidney bean,red kidney bean,red bean,dark red kidney bean,kidney bohnen,carton red kidney bean,rote bohnen
Gemischte Bohnen;d;250|mixed bean
Schwarze Bohnen;d;250|black bean,black turtle bean
Weiße Bohnen;d;250|white bean,cannellini bean,cannellini,great northern bean,navy bean,butter bean,butterbohne,white kidney bean,haricot bean,lima bean,weiße riesenbohne,weiße bohnenkerne
Pintobohnen;d;250|pinto bean,peruano bean,mayocoba bean,borlotti bean
Dicke Bohnen;g|broad bean,fava bean
Refried Beans (Bohnenmus);d;400|refried bean,refried black bean,traditional refried bean
Kichererbsen;d;250|chickpea,chick pea,garbanzo bean,garbanzo
Mais;d;285|corn,sweetcorn,sweet corn,corn kernel,maiskörner,canned corn,whole kernel corn,gemüsemais,sweet corn kernel,cream style corn,grilled corn kernel
Hominy (Pozole-Mais);d;400|hominy,white hominy
Mini-Maiskolben;d;200|baby corn,maiskölbchen
Bambussprossen;d;200|bamboo shoot,bambus schösslinge
Wasserkastanien;d;200|water chestnut
Thunfisch (Dose);d;150|tuna,canned tuna,thunfisch im eigenen saft,thunfisch,white albacore tuna,albacore tuna,tuna in water,tuna in oil,tuna in spring water,thunfisch in aufguss,thunfischfilet in aufguss
Sardellen;g;4|anchovy,anchovy fillet,sardellenfilet,anchovy paste,sardellenpaste
Milde grüne Chilis (Dose);d;120|mild green chile,mild green chili,diced green chile,diced green chili,green chilies,canned green chile,canned green chili,hatch green chile,chopped green chile,chopped green chili,mild chopped green chile
Chipotle in Adobo (Dose);-|chipotle pepper in adobo,chipotle pepper in adobo sauce,chipotle in adobo,chipotle chili in adobo sauce,chipotle chile in adobo,chipotle in adobo sauce,adobo sauce,chipotle paste,chipotle chilli paste,chipotle chili paste,chipotle en adobo,chipotles in adobo,chipotle chile,chipotle chili,chipotle chilli,chipotle chile in adobo sauce,chipotle pepper,chipotle chili in adobo,chipotle
Artischockenherzen;d;240|artichoke heart,marinated artichoke heart
Geröstete Paprika (Glas);g;80|roasted red pepper,roasted red bell pepper,jarred roasted red pepper,paprika antipasti,roasted bell pepper
Getrocknete Tomaten;g;5|sun dried tomato,sundried tomato,sun dried tomato in oil,sun dried tomato strip,sundried tomatoes,semi dried tomato
Schwarze Oliven;g;4|black olive,kalamata olive,kalamata,kalamata oliven,oliven,olive
Grüne Oliven;g;4|green olive,castelvetrano olive,manzanilla olive
Kapern;g|caper
Gewürzgurken;s;40|burger gurke,pickle,dill pickle,gherkin,cornichon,pickled cucumber,gewürzgurke
Peperoni (Glas);g|pepperoncini,pickled pepperoncini,banana pepper,pickled jalapeno,eingelegte peperoni,pickled jalapeno slice,pickled chili,jarred jalapeno,pimiento,pimientos
Eingelegte rote Zwiebeln;g|pickled red onion
Gemüsebrühe;l|vegetable broth,vegetable stock,veggie broth,veggie stock,brühe,klare brühe,klassische gemüsebrühe,mediterrane gemüsebrühe,broth,stock,vegetable bouillon,gemüsefond
Hühnerbrühe;l|chicken broth,chicken stock,geflügelbrühe,hähnchenbrühe,chicken bone broth,geflügelfond,bone broth,hühnerfond,turkey broth,hühnerbouillon
Rinderbrühe;l|beef broth,beef stock,rindfleischbrühe,rinderfond,beef bone broth,fleischbrühe,beef consomme
Fischfond;l|fish stock,seafood stock,fischbrühe,fish broth,seafood broth
Kalbsfond;l|veal stock
Mandeln;g|almond,mandelkerne,sliced almond,slivered almond,mandelblättchen,flaked almond,gehobelte mandel,mandelstift,blanched almond
Cashewkerne;g|cashew,cashew nut,cashews
Erdnüsse;g|peanut,erdnusskerne,erdnuss
Walnüsse;g|walnut,walnusskerne,walnut piece,walnuss
Pekannüsse;g|pecan,pekanusskerne,pecan half
Haselnüsse;g|hazelnut,haselnusskerne
Pistazien;g|pistachio
Pinienkerne;g|pine nut
Gemischte Nüsse;g|mixed nut,gem nüsse
Sesam;g|sesame seed,sesamsamen,sesamsaat,white sesame seed,toasted sesame seed,black sesame seed,sesame,black and white sesame seed
Kürbiskerne;g|pumpkin seed,pepita
Sonnenblumenkerne;g|sunflower seed
Chiasamen;g|chia seed
Leinsamen;g|flax seed,flaxseed,ground flaxseed,flaxseed meal
Rosinen;g|raisin,golden raisin,sultanas,sultaninen,sultana
Getrocknete Cranberrys;g|dried cranberry,cranberry,cranberries
Datteln;g;20|date,medjool date
Getrocknete Aprikosen;g|dried apricot
Kokosraspeln;g|shredded coconut,desiccated coconut,kokosflocken,coconut flake
Erdnussbutter;g|peanut butter,natural peanut butter,creamy peanut butter,smooth peanut butter,crunchy peanut butter
Mandelmus;g|almond butter,nut butter,natural nut butter
Tahini;g|tahini paste,sesampaste,sesame paste,chinese sesame paste,sesammus
Kokosjoghurt;g|coconut yogurt
Proteinpulver;g;30|protein powder,whey protein,whey protein powder,vanilla whey protein,vanilla protein powder,whey isolate protein powder,vanilla protein,flavored whey protein
Getrocknete Shiitake;g;3|dried shiitake,dried shiitake mushroom,dried mushroom,getrocknete pilze,dried chinese mushroom,dried porcini,dried porcini mushroom,getrocknete steinpilze,getrocknete muerr pilze,wood ear mushroom,dried wood ear mushroom,wood ear,porcini mushroom,ground porcini mushroom,mu err pilze
Nori-Blätter;s;3|nori,nori sheet,seaweed,nori strip
Reispapier;s;10|rice paper,rice paper wrapper,spring roll wrapper
Wan-Tan-Blätter;s;8|wonton wrapper,wonton skin,dumpling wrapper,gyoza wrapper
Hefeflocken;g|nutritional yeast
Masa Harina (Maismehl für Tortillas);g|masa harina,maseca,masa,corn masa
Kartoffelpüreeflocken;g|kartoffelpüree flocken
Apfelmus;g|applesauce,apple sauce
Kakaopulver;g|cocoa powder,cacao powder,unsweetened cocoa powder,raw cacao powder,cocoa,kakao
Dunkle Schokolade;g|dark chocolate,mexican chocolate,zartbitterschokolade
Backpulver;w|baking powder
Natron;w|baking soda,bicarbonate of soda,bicarb soda
Trockenhefe;w|yeast,instant yeast,active dry yeast,dry yeast
Gelbe Schälerbsen;g|yellow split pea,split pea,chana dal,toor dal,toor daal,moong dal,mung dal,urad dal,split mung bean,mung bean
Kichererbsenmehl;g|chickpea flour,besan,gram flour
Reismehl;g|rice flour,glutinous rice flour,sticky rice flour
Kondensmilch;l|evaporated milk
Gezuckerte Kondensmilch;l|condensed milk,sweetened condensed milk
Bratensoße (Pulver);w|gravy granule,beef gravy granule,brown gravy mix,gravy mix
Cremesuppe (Dose);d;300|cream of mushroom soup,cream of chicken soup,condensed cream of chicken soup,condensed cream of mushroom soup,cream of celery soup
Koreanische Reiskuchen;g|rice cake,korean rice cake,tteok
Kombu;g|dried kombu,kelp
Bonitoflocken;g|bonito flake,katsuobushi
Getrocknete Garnelen;g|dried shrimp
Mohn;w|poppy seed
`],
  ["trocken", false, true, `
Mehl;g|flour,all purpose flour,plain flour,weizenmehl,wheat flour,whole wheat flour,ap flour,white flour,bread flour,self raising flour,weizen vollkornmehl
Mandelmehl;g|almond flour,almond meal
Hafermehl;g|oat flour
Speisestärke;w|cornstarch,corn starch,cornflour,maisstärke,stärke,potato starch,kartoffelstärke,arrowroot,arrowroot powder,arrowroot starch,arrowroot flour,tapioca starch,tapioca flour,tapiokastärke
Zucker;w|sugar,white sugar,granulated sugar,caster sugar,cane sugar,rock sugar,castor sugar,golden caster sugar
Brauner Zucker;w|brown sugar,light brown sugar,dark brown sugar,coconut sugar,rohrzucker,palm sugar,kokosblütenzucker,vollrohrzucker,piloncillo,kokoszucker,soft brown sugar,muscovado sugar,brown soft sugar,rohrohrzucker,light brown soft sugar
Puderzucker;w|powdered sugar,icing sugar,confectioners sugar
Honig;l|honey,flüssiger honig,raw honey,runny honey,organic honey,waldhonig
Ahornsirup;l|maple syrup,pure maple syrup
Agavendicksaft;l|agave,agave nectar,agave syrup
Melasse;l|molasses,treacle
Soßenbinder;w|saucenbinder,dunkler soßenbinder,heller soßenbinder
`],
  ["gewuerz", false, true, `
Salz;w|salt,sea salt,kosher salt,meersalz,table salt,flaky salt,flaky sea salt,mineral salt,himalayan salt,pink salt,celtic salt,speisesalz,himalayan pink salt,coarse salt,salz für kochwasser,grobes meersalz,flaked salt,fleur de sel,sea salt flake,rauchsalz,diamond crystal kosher salt
Pfeffer;w|pepper,black pepper,cracked pepper,ground pepper,ground black pepper,schwarzer pfeffer,cracked black pepper,pfefferkörner,schwarze pfefferkörner,black peppercorn,peppercorn,whole black peppercorn,bunter pfeffer,whole peppercorn,pink peppercorn,kampot pfeffer,grüner pfeffer
Weißer Pfeffer;w|white pepper,ground white pepper,white pepper powder,weisser pfeffer
Paprikapulver;w|sweet paprika,paprikapulver edelsüß,edelsüßes paprikapulver,edelsüßpaprika,edelsüß paprika,hungarian paprika,paprika powder,paprika edelsüß,rosenscharfes paprikapulver,rosenpaprika,paprikapulver rosenscharf
Geräuchertes Paprikapulver;w|smoked paprika,geräuchertes paprika,smoked paprika powder,piment n de la vera,sweet smoked paprika,rauchpaprikapulver
Kreuzkümmel;w|cumin,ground cumin,cumin powder,kumin,cumin seed,gemahlener kreuzkümmel,kreuzkümmelsamen,kreuzkümmelpulver,dried cumin powder
Kurkuma;w|turmeric,ground turmeric,turmeric powder,kurkumapulver,gemahlene kurkuma
Koriandersamen (gemahlen);w|ground coriander,coriander powder,coriander seed,koriandersamen,gemahlener koriander,ground coriander seed,coriander power
Chilipulver;w|chili powder,chilli powder,red chili powder,kashmiri chili powder,kashmiri chilli powder,ancho chili powder,chipotle powder,chipotle chili powder,ground chipotle,mild chili powder,red chilli powder,chile powder,ancho chile powder,chipotle chile powder,ground chipotle chile,ancho chilli powder,guajillo chilipulver,chipotle chilipulver
Chiliflocken;w|red pepper flake,chili flake,chilli flake,crushed red pepper,red chili flake,crushed red pepper flake,milder chili mix,pul biber,gochugaru,sichuan chili flake,crushed red chili,hot pepper flake,aleppo pepper,korean chili flake,korean red pepper flake,red chilli flake
Cayennepfeffer;w|cayenne,cayenne pepper,ground cayenne pepper,ground cayenne,cayenne red pepper
Knoblauchpulver;w|garlic powder,granulated garlic,knoblauchgranulat,garlic granule
Zwiebelpulver;w|onion powder,granulated onion,onion granule,dried minced onion,dried onion powder,onion flake
Muskatnuss;w|nutmeg,ground nutmeg,geriebene muskatnuss,muskat,geriebene muskat,muskatpulver
Zimt;w|cinnamon,ground cinnamon,gemahlener zimt,zimtpulver,ceylon cinnamon,cinnamon powder
Zimtstange~Zimtstangen;s;3|cinnamon stick,cinnamon bark
Lorbeerblatt~Lorbeerblätter;s;1|bay leaf,bay leaves,lorbeer,lorbeerblätter,dried bay leaves,indian bay leaf
Gewürznelken;w|clove,ground clove,nelke,whole clove,nelkenpulver
Piment;w|allspice,ground allspice,pimentkörner,allspice berry,all spice,allspice powder,all spice powder
Kardamom;w|cardamom,ground cardamom,cardamom pod,green cardamom,green cardamom pod,gemahlener kardamom,black cardamom,black cardamom pod
Sternanis;s;2|star anise,anis,anise star
Fenchelsamen;w|fennel seed,ground fennel,ground fennel seed,fennel powder
Senfkörner;w|mustard seed,black mustard seed,yellow mustard seed,braune senfsamen,brown mustard seed,senfsamen
Kümmel;w|caraway,caraway seed,gemahlener kümmel
Bockshornklee;w|fenugreek,fenugreek leaf,kasoori methi,kasuri methi,dried fenugreek leaf,fenugreek seed
Ingwerpulver;w|ground ginger,ginger powder,dried ginger
Senfpulver;w|mustard powder,dry mustard,ground mustard,dry mustard powder
Safran;w|saffron,saffron thread,safranfäden,safranfaden
Currypulver;w|curry powder,curry,madras currypulver,madras curry pulver,madras curry powder,mild curry powder,yellow curry powder
Garam Masala;w|
Fünf-Gewürze-Pulver;w|five spice,five spice powder,chinese five spice,chinese five spice powder
Sichuanpfeffer;w|sichuan peppercorn,szechuan peppercorn,sichuan pepper,sichuan peppercorn powder,ground sichuan peppercorn
Selleriesalz;w|celery salt
Selleriesamen;w|celery seed
Wacholderbeeren;w|juniper berry
Ras el Hanout;w|ras el hanout gewürzmischung,ras el hanout spice mix
Zatar;w|zaatar,za atar
Sumach;w|sumac
Italienische Kräuter;w|italian seasoning,italian herb,dried italian herb,italian herb seasoning,getrocknete ital kräuter,dried italian seasoning,dried mixed herb,dried herb
Kräuter der Provence;w|herbs de provence,herbes de provence
Gewürzmischung;w|seasoning,spice mix,spice blend,land seasoning,paleo seasoning,all purpose seasoning
Taco-Gewürz;w|original taco seasoning mix,chicken taco seasoning mix,taco titan,chili seasoning,chili seasoning mix,taco seasoning,taco seasoning mix,fajita seasoning,mexican seasoning,fajita spice mix,taco spice mix,taco spice
Cajun-Gewürz;w|cajun seasoning,creole seasoning,cajun spice,southern creole,cajun blend,old bay seasoning,old bay,cajun spice mix,cajun gewürzmischung,southern creole cajun blend,southern creole cajun seasoning,cajun gewürz,blackening seasoning,blackened seasoning,blackening spice
Grill-Gewürz;w|bbq seasoning,steak seasoning,poultry seasoning,bbq rub,montreal steak seasoning,seasoned salt,seasoning salt
Kräuter-Knoblauch-Gewürz;w|herb and garlic blend,garlic and herb seasoning,garlic and herb blend,garlic herb seasoning,herb garlic blend,everyday blend
Zitronenpfeffer;w|lemon pepper,lemon pepper seasoning
Achiote-Paste;w|achiote,achiote powder,achiote paste,annatto,annatto seed,annatto powder
Getrocknete Ancho-Chilis;s;15|ancho chile,ancho chili,dried ancho chile,dried ancho chili,dried ancho,ancho,ancho pepper,ancho chile pepper,ancho chilli,dried ancho chilli,dried ancho chili pepper,california chile,dried california chile
Getrocknete Guajillo-Chilis;s;7|guajillo chile,guajillo chili,dried guajillo,dried guajillo chile,dried guajillo chili,guajillo,guajillo pepper,guajillo chile pepper,guajillo chilli,dried guajillo chilli,dried guajillo chili pepper,guajillo chili pepper
Getrocknete Pasilla-Chilis;s;8|pasilla chile,dried pasilla chile,pasilla,pasilla pepper,dried pasilla,dried pasilla pepper
Getrocknete Chipotle-Chilis;s;4|dried chipotle chile,dried chipotle,dried morita,dried mortita,morita chile,chile morita,dried chipotle pepper,dried chipotle chilli,dried chipotle chili
Getrocknete Arbol-Chilis;s;1|chile de arbol,arbol chile,arbol chili,dried arbol chile,chiles de arbol,arbol pepper,dried chile de arbol
Getrocknete Chilischoten;s;1|dried chili,dried chile,dried red chili,dried red chilli,dried chilli,getrocknete chilischote,dried chili pepper,dried red chili pepper,dried red chile,dried chile pepper
Brühpulver;w|bouillon,bouillon cube,chicken bouillon,bouillon powder,chicken bouillon powder,beef bouillon,chicken stock powder,gemüsebrühpulver,instant brühe,gekörnte gemüsebrühe,chicken bouillon cube,stock cube,stock powder,gemüsebrühpulver,vegetable stock cube,chicken stock cube,beef stock cube,beef bouillon cube,brühwürfel,better than bouillon,chicken powder,vegetable stock powder,beef stock powder,hühnerbrühgewürz,gemüsebrühgewürz,rinderbrühgewürz,beef stock paste,chicken stock paste,vegetable stock paste,red wine stock paste,chicken stock concentrate,beef stock concentrate,veggie stock concentrate,vegetable stock concentrate,vegetable stock pot,chicken stock pot,beef stock pot,chicken broth concentrate,turkey broth concentrate,beef broth concentrate,vegetable broth concentrate,mushroom stock concentrate,chicken bullion,beef bouillon powder,red wine jus paste
Wasser;l|water,mineralwasser,sprudelwasser,boiling water,ice water,sparkling water,filtered water,pasta water
Tex-Mex-Gewürzmischung;w|southwest spice blend,mexican fiesta spice blend,tex mex spice blend,mexican style spice mix,central american style spice mix,mexican spice blend,mexican spice,mexican spice mix,mexikanische gewürzmischung,fajita spice blend,gewürzmischung hello fiesta,southwest spice,fajita seasoning mix,chorizo chili spice blend,tam pico de gallo spice blend,mexican seasoning blend,burrito seasoning,tex mex gewürzmischung,fajita gewürzmischung,taco gewürzmischung
BBQ-Gewürzmischung;w|bbq gewürzmischung,all american spice blend,barbecue spice
MSG;w|monosodium glutamate,glutamat
Tajín (Chili-Limetten-Salz);w|tajin,tajin seasoning,tajin or chamoy sauce,green chile lime seasoning,chile lime seasoning
Adobo-Gewürz;w|adobo seasoning,sazon,sazon seasoning,sazon goya
Jerk-Gewürz;w|jerk seasoning
Ranch-Gewürz;w|ranch seasoning,ranch seasoning mix,ranch dressing mix
Dashi-Pulver;w|dashi,dashi powder,hondashi,dashi stock
Asafoetida;w|hing,asafoetida powder
Mangopulver;w|amchur,dried mango powder,mango powder
Schwarzkümmel;w|nigella seed,kalonji
Flüssigrauch;w|liquid smoke
Garnelenpaste;w|shrimp paste,belacan
Olivenöl;l|olive oil,extra virgin olive oil,light olive oil,natives olivenöl extra,evoo,virgin olive oil,garlic olive oil,sun dried tomato oil
Öl;l|oil,fett,vegetable oil,sonnenblumenöl,rapsöl,canola oil,pflanzenöl,sunflower oil,neutral oil,cooking oil,peanut oil,erdnussöl,grapeseed oil,traubenkernöl,frittieröl,safflower oil,speiseöl,groundnut oil,corn oil,rapeseed oil,neutral flavored oil,öl zum frittieren,bratöl,high heat cooking oil,flavourless oil
Avocadoöl;l|avocado oil
Kokosöl;l|coconut oil
Sesamöl;l|sesame oil,toasted sesame oil,geröstetes sesamöl,dark sesame oil,roasted sesame oil
Walnussöl;l|walnut oil
Kochspray (Öl);l|cooking spray,olive oil spray,avocado oil spray,spray avocado oil,spray olive oil,spray oil,oil spray,olive oil cooking spray,nonstick cooking spray,spray coconut oil,non stick cooking spray,nonstick spray,olive oil non stick spray,non stick spray,coconut oil spray,vegetable oil spray,canola oil spray
Chiliöl;l|chili oil,chilli oil,chili crisp,garlic chili crisp,chili garlic oil
Essig;l|vinegar,white vinegar,distilled white vinegar,weinessig,branntweinessig,kräuteressig
Weißweinessig;l|white wine vinegar,weißwein essig,weisswein essig
Rotweinessig;l|red wine vinegar,rotwein essig
Apfelessig;l|apple cider vinegar,cider vinegar,obstessig
Reisessig;l|rice vinegar,rice wine vinegar,seasoned rice vinegar,unseasoned rice vinegar
Sherryessig;l|sherry vinegar
Schwarzer Reisessig;l|black vinegar,chinese black vinegar,chinkiang vinegar,chinese black vinegar,zhenjiang vinegar
Balsamico-Essig;l|balsamic vinegar,balsamicoessig,balsamessig,balsamico essig,balsamico,balsam essig,dunkler balsamessig,balsamico rosso
Weißer Balsamico-Essig;l|white balsamic vinegar,weißer balsamessig,weißer balsamicoessig
Balsamicocreme;l|balsamic glaze,balsamico creme
Sojasauce;l|soy sauce,sojasoße,light soy sauce,soja sauce,low sodium soy,tamari,helle sojasauce,all purpose soy sauce,japanese soy sauce,coconut amino,liquid amino,shoyu,soy,soy sauce or tamari,tamari sojasauce,tamari soy sauce
Dunkle Sojasauce;l|dark soy sauce
Fischsauce;l|fish sauce,fischsoße
Austernsauce;l|oyster sauce,austernsoße
Hoisin-Sauce;l|hoisin,hoisin sauce,hoisinsoße,hoisinsauce
Teriyaki-Sauce;l|teriyaki sauce,teriyakisoße,teriyaki,teriyakisauce
Ketjap Manis;l|kecap manis,sweet soy sauce
Bulgogi-Sauce;l|bulgogisoße
Asia-Sauce;l|asiasoße
Worcestersauce;l|worcestershire sauce,worcestershire,worcester sauce,worcestersoße
Sriracha;l|sriracha sauce
Scharfe Sauce;l|hot sauce,tabasco,tabasco sauce,louisiana hot sauce,frank s redhot,frank s red hot,buffalo sauce,cholula,favorite hot sauce,valentina,tabasco chipotle sauce,chipotle tabasco sauce,cholula hot sauce
Sweet-Chili-Sauce;l|sweet chili sauce,sweet chili soße,thai chili sauce,sweet chilli sauce,thai sweet chili sauce
Chilisauce;l|chili sauce,chili soße,chilli sauce,chili garlic sauce,red chili pepper sauce,sambal oelek,sambal,chili paste,red chili paste,asia chilisoße,sambal badjak,chile garlic sauce,sriracha chili sauce,tomaten chili soße,sriracha hot sauce,chilisoße,sambal paste,sambal oelak
Scharfe Bohnenpaste (Doubanjiang);l|doubanjiang,spicy bean paste,broad bean paste,chili bean paste,spicy bean sauce,chili bean sauce,pixian doubanjiang,sichuan doubanjiang,black bean sauce,black bean garlic sauce
Fermentierte schwarze Bohnen;g|fermented black bean,douchi
Gochujang;l|gochujang paste,korean chili paste
Harissa;l|harissa paste,harissa sauce
Currypaste;l|curry paste,red curry paste,green curry paste,yellow curry paste,rote currypaste,gelbe currypaste,grüne currypaste,gelbe thai currypaste,korma paste,thai red curry paste,massaman curry paste,rote thai currypaste
Miso-Paste;l|miso,miso paste,vegane weiße misopaste,white miso,white miso paste,weiße misopaste,misopaste
Tamarindenpaste;l|tamarind paste,tamarind,tamarind concentrate,tamarind puree
Senf;l|mustard,chinese mustard,hot chinese mustard,dijon mustard,yellow mustard,mittelscharfer senf,dijon senf,scharfer senf,dijon,brown mustard,american mustard,english mustard,süßer senf,spicy brown mustard
Körniger Senf;l|whole grain mustard,wholegrain mustard,grainy mustard,grober senf,grobkörniger senf,stone ground mustard,grober dijon senf
Ketchup;l|tomato ketchup,tomatenketchup
Mayonnaise;l|mayo,light mayo,light mayonnaise,salatmayonnaise,reduced fat mayonnaise,reduced fat olive oil mayonnaise,kewpie mayonnaise,kewpie mayo,salatcreme,vegane mayonnaise,aioli,garlic aioli,plant based aioli,plant based smokey aioli,chipotle mayo,smoky aioli,olive oil mayonnaise,salat mayonnaise,smokey aioli
BBQ-Sauce;l|bbq sauce,barbecue sauce,bbq soße,organic bbq sauce
Salsa;l|pico de gallo,salsa verde,tomaten salsa soße,mild salsa,mild salsa verde,green salsa,chunky salsa,tomato salsa,red salsa,tomatillo salsa,salsa roja,pico de gallo salsa,creamy salsa verde sauce,spicy salsa,avocado mango salsa,mango salsa,guacamole salsa
Enchiladasauce;l|enchilada sauce,red enchilada sauce,green enchilada sauce,mild red enchilada sauce
Ajvar;l|mildes ajvar,aiwar
Mango-Chutney;l|mango chutney,mangochutney
Chimichurri;l|chimichurri sauce
Guacamole;g|fertige guacamole
Tex-Mex-Paste;l|chipotle sauce,taco sauce,mild taco sauce,taco soße,taco sauce mild
Ranch-Dressing;l|ranch dressing,ranch,ranch sauce,zesty ranch sauce
Meerrettich;l|horseradish,prepared horseradish
Zitronensaft;l|lemon juice
Limettensaft;l|lime juice
Mirin;l|sweet rice wine
Shaoxing-Wein (oder trockener Sherry);l|shaoxing wine,shaohsing wine,chinese cooking wine,shaoxing,rice wine,chinese rice wine,shaoxing rice wine,shao xing wine,reiswein,sake,cooking sake,dry sherry,sherry,trockener sherry,cream sherry,cooking wine
Vanilleextrakt;w|vanilla,vanilla extract
`],
  ["sonst", false, false, `
Weißwein;l|white wine,dry white wine,trockener weißwein,sauvignon blanc
Rotwein;l|red wine,dry red wine,trockener rotwein
Bier;l|beer,helles bier,lager,mexican beer
Holzspieße;s;1|schaschlikspieße,wooden skewer,skewer,bamboo skewer
`],
  ["tk", false, false, `
TK-Erbsen;g|pea,peas,frozen pea,green pea,erbse,tk erbse,frozen green pea,tiefgefrorene erbse,garden pea,petit pois,junge erbsen
TK-Edamame;g|edamame,shelled edamame,frozen shelled edamame,frozen edamame
TK-Mais;g|frozen corn,frozen corn kernel
TK-Spinat;g|frozen spinach,tk blattspinat,tiefkühlspinat,tk spinat
TK-Brokkoli;g|frozen broccoli
TK-Gemüsemischung;g|frozen mixed vegetable,mixed vegetable,frozen vegetable,frozen pea and carrot,pea carrot,frozen stir fry vegetable,stir fry vegetable,mixed veggies,veggies
Pommes frites;g|french fry,frozen french fry,french fries
`],
];

/* Weitere Schreibweisen für Einträge von oben (Schlüssel = Einkaufsname klein geschrieben), auch Schweizer Begriffe.
   Neue unbekannte Zutaten stehen nach jedem Sammellauf in data/pruefbericht.md. */
const SHOP_MORE = {
  "ganze hähnchen": "whole free range chicken,free range whole chicken,free range super chicken",
  "sauerteigbrot": "sourdough",
  "tex-mex-paste": "smoky fajita paste,smoky base paste",
  "ras el hanout": "raz el hanout",
  "grapefruits": "pink grapefruit,grapefruit juice",
  "melasse": "blackstrap molasse",
  "ahornsirup": "pancake syrup",
  "artischockenherzen": "quartered artichoke heart",
  "pinienkerne": "pinenut",
  "kichererbsen": "queen chickpea",
  "trockenhefe": "standard packet active dry yeast",
  "teriyaki-sauce": "teriyaki soße",
  "pommes frites": "pommes",
  "milch": "entrahmt milch",
  "kokosmilch": "kokosdrink",
  "hähnchenflügel": "chicken wings and carcass bone",
  "gemüsebrühe": "waldpilzfond",
  "gewürznelken": "spice clove,clavo",
  "zimtstangen": "zimtrinde,cassia cinnamon stick",
  "galgant": "galgantwurzel",
  "meerrettich": "creamed horseradish,meerrettichwurzel",
  "reis": "langkornreis,parboiled reis,reis als beilage",
  "naturreis": "parboiled langkornreis",
  "portobello-pilze": "portabella",
  "äpfel": "cooking apple,bramley apple,apfelscheibe",
  "zitronen": "zitronenecke",
  "couscous": "israeli pearl couscous,israeli couscous",
  "makkaroni": "maccaroni",
  "roastbeef": "roastbeefaufschnitt",
  "harissa": "chilipaste",
  "räucherwurst": "kolbasz",
  "rosmarin": "spice hunter rosemary",
  "schwarzer reisessig": "black rice vinegar",
  "kalbsfond": "fleischfond",
  "fischfond": "dashi broth,dashi stock,clam stock",
  "ketchup": "catsup",
  "austernsauce": "oystersauce,oyster flavored sauce",
  "tomaten": "plum tomate,eiertomate,tomatenrose",
  "basilikum": "buschbasilikum",
  "thai-basilikum": "thaibasilikum",
  "eisbergsalat": "eisbergsalatblatt,iceberg lettuces outer leaf",
  "forellen": "rainbow trout,trout",
  "weißes fischfilet": "swordfish steak",
  "tofu": "geräucherter tofu,fried tofu",
  "natron": "bicarbonate soda,bicarbonate of soda",
  "bacon": "baconstreifen,streaky bacon,smoked streaky bacon,unsmoked streaky bacon,pancetta rasher",
  "jerk-gewürz": "jerk rub gewürz,caribbean style jerk,jerk sauce",
  "knoblauchpulver": "garlic power,granulated garlic powder,granulated garlic,granulated garilc",
  "zwiebelpulver": "granulated onion powder,dehydrated onion flake,onion flake",
  "kurkuma": "tumeric,tumeric powder",
  "kreuzkümmel": "powdered cumin,jeera powder,cumin powder",
  "koriandersamen (gemahlen)": "corriander,cilantro seed,koriander pulver,korianderpulver,korianderkorn",
  "sichuanpfeffer": "szechuanpfeffer,szechuan pepper,szechuan pfeffer,sichuan peppercorn seed",
  "senfpulver": "english mustard powder,dry mustard powder",
  "kardamom": "cardamon powder,cardamon pod,kardamonkapsel,kardamomkapsel,brown cardamom,pods cardamom,cardamom pod,cardamom seed",
  "geräuchertes paprikapulver": "paprikapulver geräuchert,pimenton de la vera,hot oak smoked paprika",
  "safran": "saffron powder,safranfäden,threads saffron,saffron water",
  "oregano": "oregano powder",
  "piment": "piment d espelette,pimentpulver",
  "majoran": "beifuß",
  "salbei": "rubbed sage,powdered dried sage",
  "msg": "vegeta",
  "chiliflocken": "chilli flake,habanero chilli flake,gochugaru chile flake,gochugaru",
  "chilipulver": "kashmiri chili pulver,arbol chile powder,korean chilli powder,cayenne chili powder,guajillo chile powder,arbol chili powder,ancho chilipulver,chipotle pepper powder,chipotle chile powder,chipotle chiliflocke,kashmiri red chilli powder,kashmiri red chili powder,kashmiri chili,chili powder blend",
  "paprikapulver": "sweet paprika powder,edelsüß paprikapulver,scharf paprika,paprikapuler",
  "fünf-gewürze-pulver": "5 gewürze pulver,chinese 5 spice,5 spice",
  "speisestärke": "tapioka,katakuriko,katakuriko potato starch,sweet potato starch,maizena,cornstarch slurry,corn flour,starch",
  "haferflocken": "porridge oat,kernige haferflocke",
  "tahini": "sesampaste tahini",
  "worcestersauce": "worcestershire sauce according,worcestershiresauce",
  "sweet-chili-sauce": "sweet red chili sauce,chilisoße für huhn,sweet chicken chili sauce,thai chilli jam,sweet thai chili sauce",
  "asia-sauce": "stir fry sauce,garlic stir fry sauce,fried rice sauce,asian noodle sauce,katsu sauce,sukiyaki sauce",
  "sriracha": "sriracha chilli sauce,sriracha hot chili sauce,siracha",
  "gochujang": "gochuchang,gojuchang,kochujang,koreanische chilipaste",
  "miso-paste": "saikyo miso paste,sweet miso,red miso paste",
  "scharfe bohnenpaste (doubanjiang)": "doubajiang,doubaojiang,tobanjan,spicy bean paste",
  "röstzwiebeln": "fried shallot,crispy onion,golden fried onion,fried onion",
  "ajvar": "romesco sauce",
  "tamarindenpaste": "tamarind juice,tamarind pulp,tamarind sauce",
  "fermentierte schwarze bohnen": "preserved black bean,fermented black bean sauce",
  "jalapeños": "jalalpeno,jalapeño chilischote",
  "stangen staudensellerie": "selleriestange,celery stick",
  "frühlingszwiebeln": "alliums,cebollita,bundzwiebel mit dem grün,bundzwiebel,scallion top",
  "schalotten": "eschallot,french shallot,sambar onion,shallot onion,brown shallot,thai shallot",
  "zuckerschoten": "kefen,kaiserschote,pea pod,snow pea pod,erbsenschote,mini kefen",
  "tk-erbsen": "carrot and pea,erbsen und möhren,tiefkühlerbse,erbsli,erbse tiefgekühlt",
  "dicke bohnen": "saubohne,podded broad bean,broad bean",
  "sojasprossen": "beansprout,mungobohnensprossen,sprossen mix,ready to eat beansprout",
  "zucchini": "zucchetti,zoodles,zuchini,zucchini zoodles,zucchini squash",
  "kürbis": "butternuss kürbis,gelbfleischiger kürbis,kabocha squash,pattypan squash,winter gourd,mexican squash",
  "chinakohl": "wombok,wombok cabbage",
  "pak choi": "choy sum,chinese broccoli",
  "römersalat": "little gem,gem lettuce,little gem heart,mini lattich,lattiche,romanasalat herz",
  "blattsalat": "greek salad,eichblattsalat,bib lettuce,butter leaf lettuce,mix salad leaf,rocket salad mix,garden salad,gourmet leaf mix,greens,asian green,wildkräutersalat,crisp green salad,green salad,leafy green",
  "rote bete": "beet,ringelbete,randen",
  "chicorée": "chicory,endive",
  "schnittlauch": "chinese garlic chive,garlic chive",
  "avocados": "avocado mash,avocado sauce",
  "aprikosen": "stone fruit",
  "getrocknete aprikosen": "softaprikose,mixed dried fruit,backobst",
  "getrocknete cranberrys": "mixed dried apricots cranberries raisins",
  "rosinen": "rasin,sultana,flame raisin,korinthe,kalifornische rosine",
  "passierte tomaten": "carton passata,tomato passata,puréed tomato,tomato concentrate",
  "paniermehl": "breadcrumb,italian breadcrumb,semmelbrösel,stuffing,stuffing cube,cornflake crumb,corn flake crumb",
  "walnüsse": "baumnusskern",
  "pekannüsse": "pekannusskern,pecannuss",
  "pistazien": "pistachio nut,pistazienkern",
  "cashewkerne": "cashewnuss,cashew paste,cashew nut paste,cashewnussmus",
  "mandeln": "mandelkern,mandelblatt,abgezogen mandelkern",
  "erdnussbutter": "erdnussmus,powdered peanut butter",
  "rinderhackfleisch": "beef mince,beef ground,chuck mince,mince beef,bell ground beef,rinder hackfleisch",
  "gemischtes hackfleisch": "beef pork mince,beef and pork mince,hackfleisch halb halb,beef and pork",
  "schweinehackfleisch": "pork sausage meat,bulk pork sausage,hackfleisch vom schwein",
  "schweineschulter": "slow cooker pernil,carnitas",
  "schweinefilet": "schweinsfilet",
  "lammkoteletts": "lammrack,rack of lamb,lamb rack,lammlachs",
  "geriebener käse": "vegan cheese,pizzakäse,raclettekäse,plant based grated cheese",
  "seelachsfilet": "pollock",
  "thunfisch (dose)": "thunfisch natur,thunfisch in olivenöl,thunfischfilets,albacore tuna",
  "tintenfisch": "squid,squid ink",
  "jakobsmuscheln": "jakobsnuss",
  "krabbenfleisch": "nordsee krabbenfleisch,eismeergarnele,potted shrimp,brown shrimp,crab meat",
  "rohschinken": "gammon",
  "sahne": "double cream,saucen halbrahm,dairy cream,crème légère,rahm,vollrahm,halbrahm,rama cremefine",
  "saure sahne": "sourcream,saurer halbrahm,frischecreme,sour cream pkt",
  "quark": "halbfettquark",
  "joghurt": "raita,mint raita,hung curd,curd,thick curd",
  "eigelb": "eigelbe",
  "eier": "quail egg,quails egg,wachtelei",
  "margarine": "country crock spread,smart balance",
  "schwarze oliven": "nocellara olive",
  "grüne oliven": "stuffed olive,pimiento stuffed olive,spanish olive,alcaparrado",
  "kapern": "brined caper,capper,kapernapfel,caper berry",
  "peperoni (glas)": "pepperoncini,peppadew,pickled cherry pepper,piquillo pepper,pickled jalapeño,pickled chilli,golden greek peperoncini",
  "gewürzgurken": "senfgurke,sandwichgurke,sour pickle",
  "essig": "distilled vinegar",
  "balsamico-essig": "dark balsamic vinegar,aceto balsamico,balsamico essig barrique",
  "agavendicksaft": "golden syrup,maltose,fiber syrup",
  "zucker": "swerve,rock sugar,granulated white sugar",
  "masa harina (maismehl für tortillas)": "masa,corn masa dumpling",
  "maistortillas": "corn tacos,soft corn taco,corn tostada shell,mais tortilla,corn tortilla,food for life corn tortilla",
  "taco-schalen": "stand n stuff taco shell,tostada shell,corn tostada",
  "reisessig": "rice vinegar",
  "bier": "guinness extra stout,schwarzbier,kirschbier,guinness beer,guinness,dark beer,stout beer,stout",
  "weißwein": "white wine like pinot grigio,sauvignon",
  "hähnchenfleisch": "deli chicken meat",
  "shaoxing-wein (oder trockener sherry)": "chinesischer kochwein,shaoxing cooking wine,shaoxing reiswein",
  "mirin": "mirin rice wine,mirin reiswein",
  "dashi-pulver": "dashi,dashi mix",
  "kombu": "kombu alge",
  "nori-blätter": "seaweed,furikake,seaweed salad,nori seaweed",
  "getrocknete shiitake": "wood ear,black fungus",
  "refried beans (bohnenmus)": "bean dip,refried pinto bean",
  "bratensoße (pulver)": "gravy powder,rahmsoße,rahmsoße zu braten",
  "tomatenpesto": "sun dried tomato paste,sundried tomato paste,sun dried tomato bruschetta,bruschetta,pepper bruschetta,tomato bruschetta",
  "getrocknete tomaten": "tomaten in öl,halbgetrocknete tomate,sun dried tomato packed in oil,sun dried tomato strip in oil,sundried tomato in oil,sun dried tomato in oil",
  "tk-edamame": "edamame bean,podded edamame bean",
  "rosenkohl": "sprout",
  "kochspray (öl)": "pam cooking spray,spray extra virgin olive oil,baking spray,extra virgin olive oil spray",
  "zitronengras": "lemongrass paste,zitronengrasstange",
  "limettenblätter": "zitronenblatt,kaffir limettenblätter",
  "flüssigrauch": "liquid smoke",
  "vanilleextrakt": "vanille",
  "ranch-dressing": "buttermilk ranch dressing",
  "minze": "pfefferminze,pfefferminze",
  "petersilie": "glattblättrige petersilie,parsley flake,parsely,parlsey",
  "griechischer joghurt": "greek yogurt,greek style yoghurt,greek style yogurt,griechischer jogurt,griechischer jogurt nature,griechischer joghurt nature,% greek yogurt",
  "speckwürfel": "bacon lardon,smoked bacon lardon,durchwachsen geräucherter speck,smoked pancetta",
  "tomatenmark": "paprikamark,tomatenpüree",
  "weizentortillas": "old el paso flour tortilla for burrito,old el paso flour tortilla for soft taco and fajita,tortilla old el paso flour tortilla for burrito,tortilla old el paso flour tortilla for soft taco and fajita,minitortilla mit mais,roti",
  "mehl": "weizenmehl typ,all purpose,panko mehl,weissmehl,ruchmehl,halbweissmehl",
  "möhren": "chantenay carrot,karotte,rüebli",
  "butterschmalz": "bratbutter",
  "hähnchenbrustfilet": "pouletbrüstli,poulet steak,pouletbrust,pouletgeschnetzeltes,poulet minifilet,hähnchenminutenschnitzel",
  "garnelen": "rohe crevettenschwanz,crevetten,crevettenschwänze,rotgarnele,garnele roh",
  "hähnchenschenkel": "pouletschenkel,poulet unterschenkel",
  "brühpulver": "vegetable bouillon powder,gekörnte brühe,beef base,chicken base,better than bouillon beef base,beef bouillon base,gemüsebouillon,fleischbouillon",
  "garam masala": "garam masala powder",
  "pfeffer": "black peper,black and white peppercorn,cracked black peppercorn,bunter pfeffer,black pepper powder,steakpfeffer,smoked black pepper",
  "salz": "meersalzflocke,rock salt,black salt,smoked salt,sal,grain salt,kochsalz,jodsalz,steaksalz,sonnenflocken grob meersalz",
  "wasser": "eiswürfel,soda water,club soda,carbonated water,mineralwasser,mineralwasser mit kohlensäure,ice cube,salzwasser,tap water,running tap water,gallon water,pasta cooking water,ice,ice cube",
  "rinderschmorbraten": "beef tip,slow cooked beef brisket,chuck roast steak,beef chuck steak,birria meat,beef rump,barbacoa",
  "öl": "neutral cooking oil,mustard oil,oil for deep frying,vegetable cooking oil,keimöl,neutral oil for shallow frying,neutral oil",
  "olivenöl": "extravirgin olive oil,olive pomace oil,extra virgin olive oil",
  "sesamöl": "sesame seed oil",
  "schwarze bohnen": "progresso black bean",
  "weiße bohnen": "cannellinibohne",
  "kidneybohnen": "spicy chili bean,chili bean,red kidney bohne,dark kidney bean,chili bean",
  "hühnerbrühe": "progresso chicken broth",
  "chilischoten": "chile güero,roter chili,thai green chilly,rote peperoni,thai green chilli,red bird s eye chilli,thai pepper,red thai pepper,thai chillies,ñora pepper",
  "rote zwiebeln": "purple onion",
  "zwiebeln": "onioin,talespoon onion,cebolla",
  "sardellen": "anchovy fillet in oil",
  "weißer balsamico-essig": "weißer balsamico,golden balsamic vinegar,aceto balsamico bianco,heller balsamico essig",
  "brauner zucker": "piloncillo cone,piloncillo,brauner kandis,rohzucker,demerara sugar,palmzucker",
  "mayonnaise": "real mayonnaise,hellman s light mayonnaise",
  "kürbiskerne": "pepita",
  "chipotle in adobo (dose)": "chipotle in adobo pepper,adobo chipotle pepper,chipotle en adobo,chipotle en adobo sauce",
  "schweinefleisch": "schinkengulasch vom schwein,slow cooked british pork",
  "kabeljaufilet": "kabeljaustück,kabeljau rückenfilet,smoked haddock fillet",
  "holzspieße": "holzspiesschen,holzspiess",
  "kirschtomaten": "cherry tomaten,rote und gelbe kirschtomate,tomaten cherry",
  "polenta": "yellow cornmeal,grits,stone ground grit",
  "sojasauce": "tamari sauce,helle sojasoße,soy sauce mix,coco amino,shoyu",
  "lorbeerblätter": "bayleaf",
  "muskatnuss": "nutmeg powder",
  "thymian": "lemon thyme,thymianblätter",
  "kartoffeln": "yukon potato,pellkartoffel,mehlig kochende kartoffel",
  "spargel": "asparagus spear",
  "monterey-jack-käse (oder junger gouda)": "colby monterey jack cheese,colby monterey jack cheese blend",
  "blätterteig": "sheet puff pastry,puff pastry sheet,ready rolled puff pastry,sheets of puff pastry",
  "krautsalat-mix": "carrot and cabbage mix,red cabbage and carrot mix,crunchy veg",
  "scharfe sauce": "frank s hot sauce,buffalo wing sauce",
  "rinderbrühe": "beef stock pot",
  "feta": "fetakäse",
  "mais": "kernel corn with red and green pepper,whole kernel corn",
  "italienische kräuter": "italian mixed herb,italian herb mix",
  "bbq-sauce": "bbq mayo",
  "burgerbrötchen": "dog bun",
  "baguette": "french baguette,baguette brot,baguettebrötchen",
  "ciabatta": "ciabatta brot,ciabatta loaf",
  "risottoreis": "risotto reis",
  "fischsauce": "thai fish sauce,thai fischsauce,fish sauce",
  "tortillachips": "corn tortilla chip",
  "putenbrust": "putenbrustschnitzel,turkey breast cutlet",
  "nudeln": "spiralnudel,fideo,noodle",
  "limetten": "kaffir lime,avocado and lime wedge,lime peel",
  "cayennepfeffer": "cayenne pfeffer,cayenne powder,red cayenne pepper",
  "sherryessig": "sherry essig",
  "paprika": "mixed colour pepper,pimentos,bell pepper red,peppers pepper,rainbow pepper,fire roasted pepper,sweet pepper,yellow and red pepper,red and yellow pepper,peppers and red onion",
  "suppenknochen": "rinderknochen,beef bone",
  "mandarinen": "tangerine peel,mandarin orange,mandarin orange slice,clementine",
  "currypaste": "rogan josh curry paste",
  "orangen": "orangenscheibe,naval orange",
  "ziegenkäse": "ziegenfrischkäsetaler,ziegenfrischkäse,ziegenkäserolle",
  "chilisauce": "dipping sauce",
  "enchiladasauce": "tomatillo sauce,chile enchilada sauce,guajillo sauce,somos enchilada green sauce,green enchilada sauce",
  "salsa": "tomatensalsa,salsa würzsoße,salsa würzsauce,tomatillo salsa,pico de gallo,salsa sauce",
  "rinderfilet": "eye fillet,beef loin,rinderfiletsteak",
  "frischkäse": "doppelrahmfrischkäse,bar of cream cheese,philly cream",
  "toastbrot": "sandwichtoast,toast,vollkorntoast,toastscheibe,shokupan",
  "adobo-gewürz": "adobo",
  "kochschinken": "kasseleraufschnitt,canadian bacon",
  "mandelmilch": "almond breeze almondmilk,almondmilk",
  "knoblauchzehen": "easy garlic,garlic paste,garlic oil,knoblauchknolle,dientes de ajo,diente ajo,garlic oil",
  "sesam": "sesamkörner",
  "fenchelsamen": "fenchelsaat,anispulver,anissamen",
  "bockshornklee": "bockshornkleesamen,kasuri methi,kasoori methi,fenugreek powder,palak",
  "chorizo": "chorizo wurst,mexican chorizo,nduja,sujuk",
  "putenbacon": "putenspeck,turkey leg bacon",
  "schmand": "laktosefrei schmand",
  "pesto": "pesto alla genovese,gremolata",
  "pfirsiche": "stone fruit",
  "knoblauch-ingwer-paste": "ginger garlic,garlic ginger scallion paste",
  "ingwer": "ginger juliennes",
  "limettensaft": "key lime juice",
  "zitronensaft": "ml lemon juice",
  "kalbsschnitzel": "kalbshack",
  "pflaumen": "zwetschge,zwetschgen",
  "kerbel": "kerbelblättchen",
  "wan-tan-blätter": "wan tan teigblätter",
  "rindersteak": "beef stir fry,rinder hüfte,stir fry beef,beef for stir fry",
  "koriander": "cilantro root,coriander leaf",
  "gemischte kräuter": "woody herb,herb,herb mix",
  "glasnudeln": "cellophane noodle,vermicelli glasnudel,bean thread noodle",
  "getrocknete chilischoten": "mulato pepper,morita pepper,piquin pepper,mexico dry chile",
  "dunkle sojasauce": "dunkle sojasoße",
};
/* Zutaten, die erst durch die größeren Quellen dazukamen */
SHOP_DICT.push(
  ["obst", true, false, `
Erbsensprossen;g|pea shoot,pea shoots
Fenchelgrün;h|fennel frond
Zucchiniblüte~Zucchiniblüten;s;10|squash blossom,large squash blossom,zucchini blossom,courgette flower
Feige~Feigen;s;40|fig,fresh fig
Chayote~Chayoten;s;200|chayote,chayote squash
Romanesco;s;600|romanesco
Bohnenkraut;h|savory,summer savory
Bärlauch;h|wild garlic,ramson
Grapefruit~Grapefruits;s;300|grapefruit
`],
  ["trocken", false, false, `
Trockenpflaumen;g;8|prune,pitted prune,dried plum,backpflaume
Salzzitronen;s;60|preserved lemon,eingelegte zitrone
Eingelegter Ingwer;g|pickled ginger,sushi ginger
Gelatine;-|gelatine,gelatin,weiße gelatine,powdered gelatin
Kartoffelrösti;g|hash brown,tater tot,rösti,kroketten
Erythrit;g|erythritol,granulated erythritol
Kokosnuss;g|coconut,creamed coconut
Johannisbeergelee;l|red currant jelly,redcurrant jelly
Aprikosenmarmelade;l|apricot preserve,apricot jam,aprikosenkonfitüre
Lammfond;l|lamb stock,lamb broth
Tomatensuppe (Dose);d;400|condensed tomato soup,tomato soup
Wasabi;w|wasabi,wasabi paste
Filoteig;g|filo pastry,phyllo dough,filo,filoteig,yufkateig
Croutons;g|crouton
Rosenharissa;w|rose harissa,rose harissa paste
Malzessig;l|malt vinegar
Tempuramehl;g|tempura batter mix,tempura flour,tempura batter
Cranberrysauce;g|cranberry sauce
Minzsauce;l|mint sauce
Xanthan;w|xanthan gum
Hefe;-|hefe,fresh yeast
Zuckerrübensirup;l|zuckerrübensirup
Frühlingsrollenblätter;s;20|egg roll wrapper
Caesar-Dressing;l|caesar dressing,caesar salad dressing
Blauschimmel-Dressing;l|blue cheese dressing
Italienisches Dressing;l|italian dressing
Süßkartoffelpommes;g|sweet potato fry,sweet potato fries
Eingelegte Zwiebeln;g|pickled onion
Maronen;g|chestnut,vac packed chestnut,vacuum packed chestnut
`],
  ["fleisch", true, false, `
Schweineschwarten (Pork Rinds);g|pork rind,chicharron,chicharrones
Schinkenschnitzel;g;150|schinkenschnitzel,schinkenschnitzel aus oberschale vom schwein
Räucherhaxe;g|smoked ham hock,ham hock
Hühnerleber;g|chicken liver
Rinderrouladen;g;150|rinderroulade
Räuchermakrele;g|smoked mackerel fillet
Markknochen;g|marrow bone,beef marrow bone
`],
  ["kuehl", true, false, `
Camembert;g|camembert,brie
Flammkuchenteig;-|flammkuchenteig
`],
  ["sonst", false, false, `
Weinbrand;l|brandy,cognac
Wodka;l|vodka
Tequila;l|tequila
Gin;l|gin,sloe gin
Marsala;l|marsala,marsala wine
Portwein;l|port,port wine,madeira,madeira wine,portwein
Prosecco;l|prosecco,champagne,sparkling wine
Kaffee;l|coffee,brewed coffee,strong coffee
Cola;l|coca cola,coke
`]);

/* Häufige Zutaten, die noch als unbekannt durchgingen (Auswertung vom 24.12.2026) */
SHOP_DICT.push(
  ["obst", true, false, `
Kirschen;g|cherry,cherries,kirsche,sour cherry,sauerkirsche
Brombeeren;g|blackberry,blackberries,brombeere
Preiselbeeren;g|preiselbeere
Passionsfrüchte;s;40|passionsfrucht,passion fruit,maracuja
Rhabarber;g|rhubarb,forced rhubarb
Quitten;s;250|quince,quitte
Kakis (Sharon);s;180|sharonfrucht,kaki
Melone;g|galiamelone,netzmelone,charentais melone,honeydew melon,cantaloupe
Schwarzwurzeln;g|schwarzwurzel,salsify
Daikon-Kresse;g|rote daikon kresse,daikon kresse,rote daikonkresse
Bittermelone;s;200|bitter melon
Taro;g|taro
Portulak;g|purslane,winterportulak,verdolagas
Microgreens;g|microgreen,micro green,erbsengrün,sprouted seed
Collard Greens (oder Grünkohl);g|collard green,spring green,silverbeet
Bananenblätter;s;30|banana leaf,bananenblatt,banana blossom
Pandanblätter;s;5|pandan leaf
Zitronenmelisse;h|zitronenmelisse,vietnamese balm
Zitronenthymian;h|zitronenthymian
Shiso;h|shiso,vietnamese perilla,perilla
Culantro (langer Koriander);h|culantro,ngo gai,rau ram,vietnamese coriander
Wildkräuter;g|wildkraut,wildkräuter
Gemischtes Gemüse;g|vegetable,gemischtes gemüse,seasonal vegetable,mediterranean vegetable,veg,mediterranean veg,saisongemüse,karotte lauch mix,chinesischer gemüsemix,crunchy veg,stir fry mix,classic mixed vegetable
`],
  ["trocken", false, false, `
Bohnen (Dose);d;250|bean,bohnen,bohnen mix,pulse,bean blend,three bean blend,southwestern black bean,baked bean,mais mit kidney bohnen
Sojabohnen;g|soybean,soya bean,sojabohne
Getrocknete Hülsenfrüchte;g|dried legume,15 bean soup
Augenbohnen;g|black eyed pea,augenbohne
Mungbohnen;g|split moong dal,mungbohne
Schwarze Linsen (Urad Dal);g|mash dal,maash dal
Buchweizen;g|buckwheat,buckwheat groat,buchweizenmehl
Freekeh;g|freekeh
Dinkel;g|spelt grain,grain blend
Lasagneblätter und Cannelloni;g;20|lasagne blatt,lasagneblatt,cannelloni,manicotti,no boil lasagna noodle
Sahnemais (Dose);d;400|creamed corn
Selbsttreibendes Mehl (oder Mehl mit Backpulver);g|self rising flour
Kokosmehl;g|coconut flour,kokosmehl
Hartweizenmehl;g|durum atta flour,duram atta flour,atta flour,maida,stoneground rye flour,dinkelmehl
Maischips;g|frito,fritos chip,nacho cheese tortilla chip,mais chip,dorito,wonton chip,wonton strip
Kartoffelchips;g|potato chip,crisp,kartoffelchip,gemüsechip,kettle potato chip,home chip,krabbenchip
Cracker;g|cracker,ritz cracker,saltine cracker,cream cracker
Knäckebrot;s;10|knäckebrot,melba toast
Laugengebäck;s;80|laugenbrezel,laugenbrötli
Gefüllte Nudeln (Tortellini, Ravioli);g|ravioli,tortellini,tortelloni,cheese tortellini,lobster ravioli,tortelli
Kokoswasser;l|coconut water,coconut juice
Kokossahne;l|kokossahne,coconut cream powder
Kokosmilchpulver;g|coconut milk powder,coconut powder
Sahnesauce (Basis);l|cream sauce base
Sauce Hollandaise;l|sauce hollandaise,hollandaise
Macadamianüsse;g|macadamia nüsse,macadamia nuss,macadamia nut,macadamia,candlenut
Schokolade;g|schokolade,chocolate,baking chocolate,zartbitter kuvertüre,semi sweet chocolate chip,kuvertüre
Marmelade;g|konfitüre,jam,strawberry jam,raspberry jam,orange marmalade,marmalade,himbeerkonfitüre,pflaumenkonfitüre,sauerkirschkonfitüre,peach jam,cherry jam,preiselbeerkonfitüre,wildpreiselbeerenmarmelade,blueberry jam
Zitronat und kandierte Früchte;g|candied fruit
Getrocknete Goji-Beeren;g|goji berry,red date,chinese red date
Ketjap-Glasur (süße Sojaglasur);l|sweet soy glaze,sweet dark soy sauce,sweet savoury glaze
Demi-Glace;l|demi glace,beef demi glace,bratenfond,gravy,bratensauce,red wine jus,pan juice
Zwiebelsuppe (Pulver);-|onion soup mix,zwiebelsuppenpulver,french onion soup mix
Kernemischung;g|seed,mixed seed,hemp heart
Granola;g|granola,cheerio,streusel
`],
  ["fleisch", true, false, `
Schweinshaxe;g|pork shank,pork hock,schweinehaxe,eisbein,pork leg
Kaninchen;g|rabbit
Wildfleisch;g|venison mince,wildschweinbraten,wildschweinsteak,rehkarree,goat,goat meat,mutton,lamb or goat
Wiener Würstchen;s;60|wiener,wiener würstchen,hot dog,hotdog,beef frank,kabanossi,mettenden,rindswurst,schinkenmettwürstchen,mettwürstchen
Fleischwurst;g|fleischwurst,spam,cha lua
Kalbfleisch;g|veal breast,kalbsnuss,kalbsrückensteak,veal and pork mince
Ente oder Gans;g|gans
Perlhuhn;s;1200|perlhuhn,guinea fowl,pheasant,partridge,poussin,cornish game hen
Rinderzunge;g|beef tongue,kalbszunge
Ochsenschwanz;g|oxtail,beef oxtail
Kutteln und Innereien;g|beef tripe,honeycomb tripe,beef intestine,chicken gizzard,liver spread,pate,kalbsnierli,chicken feet,beef feet
Rinderbacken;g|beef cheek,rumba beef cheek
Bresaola;g|bresaola,rinderschinken,pastrami
Corned Beef;g|corned beef,corned beef brisket
Fleischbällchen;g|meatball,frozen meatball
Makrele;g|mackerel,mackerel fillet
Hering;g|herring,herring fillet,pickled herring
Sardinen;g|sardine,sardinen
Seeteufel;g|monkfish,monkfish fillet,seeteufel
Barsch oder Dorade;g|wolfsbarsch,doradenfilet,dorade,red mullet,rotbarbenfilet,mojarra fish,bass
Plattfisch (Scholle, Seezunge);g|lemon sole,lemon sole fillet,sole fillet,dab fillet,goldbuttfilet,scholle,seezunge
Rotbarsch;g|rotbarsch,steinbeißerfilet,lengfischfilet,schellfischfilet,haddock loin,felchenfilet
Hummer;g|lobster,lobster meat,langoustine,kaisergranat
Austern;s;20|oyster,auster
Tintenfischringe;g|calamares,tintenfischring,pulpo,octopus,octopusbeine
`],
  ["kuehl", true, false, `
Käse;g|assorted cheese,queso duro,kraft velveeta,velveeta,cheese product
Schmelzkäse;g|schmelzkäse,cheese spread,laughing cow,cheez whiz
Appenzeller;g|appenzeller,appenzellerkäse,tilsiter,sbrinz,emmentaler cheese,rahmkäse,red leicester,red leicester cheese,wensleydale,asiago,asiago cheese,provola cheese
Meerrettich-Frischkäse;g|meerrettich frischkäse,frischkäse mit meerrettich
Tzatziki;g|tzatziki,tsatsiki,tzatziki sauce
Kefir;l|kefir
Soja-Joghurt;g|sojajoghurt,sojaghurt,soy yogurt,vegan yogurt,cashewmilk yogurt
Kürbispüree;g|kürbispüree,pumpkin puree
Kartoffelpüree;g|kartoffelpüree,mashed potato
Kartoffelklöße;g|kloßteig thüringer art,kartoffelkloß,kloßteig,mini kloß,kartoffelpufferteig
Falafel;g|falafel
Mürbeteig;-|pie crust,shortcrust pastry,double pie crust,strudelteig,kuchenteig
Brötchenteig (Dose);-|crescent roll,refrigerated crescent roll
Seidentofu;g|seidentofu
Fermentierter Tofu;g|red fermented bean curd,fermented bean curd,red fermented tofu,red tofu,fermented red bean curd
Tofublätter;g|bean curd sheet,bean curd stick
Veganes Fleisch;g|vegane filetstück hähnchen art,veganes gyros,vegan chicken piece,plant chicken piece,vivera plant chicken piece,plant based ground,vegetarian sausage,vegetarische bratwurst,plant based crumbed chicken,impossible burger,beyond beef plant based ground
`],
  ["brot", false, false, `
Maisbrot;g|cornbread,corn bread,honey butter cornbread
Bauernbrot;g|bauernbrot,brotlaib,country bread,brotfladen,pumpernickel
Focaccia;g|focaccia,focaccia bread
English Muffins;s;60|english muffin,crumpet,biscuit
Brioche;s;60|brioche,kaiser bun,bun slider
Maisbrot-Backmischung;-|cornbread mix,corn bread mix,corn muffin mix,bisquick mix,bisquick baking mix
`],
  ["gewuerz", false, true, `
Rosa Pfefferbeeren;w|rosa beere,rosa pfefferbeere,rosa pfefferkorn,rote pfefferkörner
Muskatblüte;w|mace,mace blade
Bouquet garni;-|bouquet garni,kräutersträußchen
Ajowan;w|carom seed,ajwain seed
Galgantpulver;w|sand ginger,sand ginger powder
Baharat;w|baharat,berbere,ethiopian berbere,berbere spice
Vanilleschote;s;3|vanilleschote,vanilla pod
Lebensmittelfarbe;-|food coloring,food colouring,red food coloring,yellow food coloring,orange food colour
Süßstoff;-|sweetener,stevia,allulose monk fruit sweetener
Getrocknete Limetten;s;5|dried lime,black lime
Granatapfelpulver;w|pomegranate powder
Pökelsalz;w|pink curing salt
Kewra-Wasser;w|kewra water,kewra essence,rosewater,rose water
`],
  ["sonst", false, false, `
Granatapfelsirup;l|pomegranate molasses,granatapfelmelasse
Granatapfelsaft;l|pomegranate juice
Obstessig;l|obst essig,himbeeressig,raspberry vinegar,champagne vinegar,coconut vinegar,cane vinegar,sugar cane vinegar,cane sugar vinegar,zitronenessig
Ponzu;l|ponzu,ponzu sauce,yuzu ponzu sauce,mentsuyu
Würzsauce;l|maggi,maggi sauce,brown sauce,steak sauce
Rinder- oder Bratfett;g|beef tallow,suet,beef suet,bacon grease,niter kibbeh,rendered chicken fat,vegetable shortening
Trüffelöl;l|truffle oil
Kürbiskernöl;l|kürbiskernöl
Gurkenwasser;l|pickle juice,gurkenwasser,dill pickle juice,cornichon gurkenwasser
Remoulade;l|tartar sauce,tartare sauce,remoulade,kräuterremoulade
Käsesauce;l|cheese roux concentrate,queso sauce,creamy queso sauce,spicy queso blanco sauce,nacho cheese sauce,cheese sauce,salsa con queso
Mole;g|mole sauce,mole,mole paste,mole concentrate
Sofrito;g|sofrito,red sofrito,soffritto mix,mirepoix concentrate
Knoblauchsauce;l|garlic sauce,knoblauchsoße,vegan garlic sauce,zankou chicken garlic paste
Burger-Sauce;l|burger sauce,cocktail sauce,pink sauce
Honig-Senf-Sauce;l|honey mustard sauce,honig senf,honey mustard dipping sauce,honigsenf
Erdnusssauce;l|peanut sauce,thai peanut sauce,satay sauce
Schwarze-Bohnen-Sauce;l|chinese black bean sauce,black bean paste,chu hou paste,char siu sauce
Alfredo-Sauce;l|alfredo sauce,bertolli alfredo sauce
Nuoc Cham;l|nuoc cham,prik nam pla sauce
Currysauce;l|curry sauce,yellow coconut curry sauce,curry base sauce
Japanische Currywürfel;g|curry roux,japanese curry roux,beef stew roux
Relish;g|pickle relish,sweet pickle relish,dill relish,sweet relish,tomato relish
Giardiniera (Mixed Pickles);g|giardiniera,pickled giardiniera,pickled carrot,pickled vegetable,silberzwiebel,perlzwiebel
Eingelegtes Senfgemüse;g|pickled mustard green,preserved chinese turnip,pickled radish,pickled daikon,pickled daikon and carrot
Fruchtchutney;g|mustard relish,chutney,tamarind chutney,aprikosenchutney
Apfelwein (Cider);l|cider,apfelwein,apple cider,cidre
Whiskey;l|whiskey,whisky,bourbon,honey whiskey,bourbon whisky,irish whiskey
Wermut;l|vermouth,wermut,noilly prat
Calvados oder Schnaps;l|calvados,schnaps,rum
Sherry;l|sherry wine,sweet sherry wine
Tomaten-Muschel-Saft (Clamato);l|clamato juice,clam juice
Espressopulver;w|espressopulver,espresso powder
Tee;w|schwarzteeblättchen,tee
Kakaonibs;w|cacao nib
Kaviar;g|kaviar,keta kaviar,fish roe
Ssamjang;g|ssamjang,doenjang,soybean paste,sweet bean sauce
Tortilla-Kit;-|carne asada steak street taco kit,barbacoa beef street taco kit,chipotle chicken burrito bowl kit,asado chicken street taco kit,enchilada dinner kit,fajita dinner kit,taco kit,street taco kit,tortilla kit
`],
  ["tk", false, false, `
Fischstäbchen;s;30|fischstäbchen,fish finger
Gyoza (TK);s;20|gyoza,vegetable gyoza,egg roll
`]);
/* Muster für Zutaten, die sich nicht einzeln aufzählen lassen, wird zuletzt versucht: [Muster, Einkaufsname].
   LOOSE_SAUCE: Soßen, Brühen, Pasten. LOOSE: alles andere, nur ohne ablenkendes Hauptwort (LOOSE_NOT). */
const LOOSE_SAUCE = [
  [/^(enough |ml )?water\b/i, "wasser"], [/\brub\b/i, "gewürzmischung"], [/hummus$/i, "hummus"], [/cream of (chicken|mushroom|celery)/i, "cremesuppe (dose)"],
  [/\b(dressing|vinaigrette)$/i, "italienisches dressing"], [/\bsalsa( verde| dip)?$/i, "salsa"], [/\benchilada sauce$/i, "enchiladasauce"],
  [/\b(marinara|arrabi\w+ sauce|tomato (and basil )?sauce|tomato base sauce|pasta sauce)\b/i, "marinara-sauce"], [/\b(bbq|barbecue|barbeque)[ -]?(sauce|soße)$/i, "bbq-sauce"],
  [/\b(tabasco|hot sauce|pepper sauce|buffalo( hot)? sauce|habanero sauce|chilli? garlic sauce|garlic chilli? sauce|chilli? crisp|sambal)\b/i, "scharfe sauce"],
  [/curry ?-?past[ea]$|\btandoori-?paste|\blaksa paste|thai style paste/i, "currypaste"], [/\b(chilli?|chile)[ -]?past[ea]$/i, "harissa"],
  [/\b(bouillon|stock)( |-)(cubes?|powder|base|granules|concentrate|pot)|\bbouillon$/i, "brühpulver"], [/\bchicken (stock|broth)\b/i, "hühnerbrühe"], [/\bbeef (\w+ )?(stock|broth)\b/i, "rinderbrühe"],
  [/\b(vegetable|mushroom|pork|turkey|master) (stock|broth)\b/i, "gemüsebrühe"], [/\bmayo(nnaise)?$/i, "mayonnaise"], [/\b(mustard|senf)$/i, "senf"], [/\bguacamole\b/i, "guacamole"],
  [/\b(taco shells?|crisp corn tacos?)$/i, "taco-schalen"], [/\btortilla (bowls?|pockets?|rounds|wraps?)\b|\bwraps?$/i, "weizentortillas"], [/\btortilla chips?\b/i, "tortillachips"],
  [/\b(cole ?)?slaw( mix)?$/i, "krautsalat-mix"], [/\b(pickled|pickles|gherkin)/i, "gewürzgurken"], [/\bmilk$/i, "milch"], [/\bspray$/i, "kochspray (öl)"], [/(öl|\boil)$/i, "öl"],
  [/\b(gewürz|rub)$/i, "gewürzmischung"], [/brühe$/i, "gemüsebrühe"], [/dressing$/i, "italienisches dressing"],
];
const LOOSE = [
  [/\b(thunfisch|tuna).*steak/i, "thunfischsteaks"], [/geräucherter lachs|smoked.*salmon|stremellachs/i, "räucherlachs"], [/knochen$/i, "suppenknochen"], [/lasagn[ea]/i, "lasagneplatten"], [/butter$/i, "butter"],
  [/\bpork (shoulder|butt|picnic)|schweinenacken|schweinsvoressen|shoulder of pork/i, "schweineschulter"], [/\b(lamb|lamm)/i, "lammfleisch"],
  [/\b(chicken|hähnchen).*\b(thighs?|legs?|drumsticks?|drumettes?|keulen?)\b|\b(drumsticks?|thighs?).*chicken/i, "hähnchenschenkel"], [/\bchicken wings?|\bwings\b/i, "hähnchenflügel"], [/\bchicken breasts?\b|\bhähnchen.*(brust|brüste|schnitzel)/i, "hähnchenbrustfilet"],
  [/\bwhole.*chicken$|\bmaishähnchen/i, "ganze hähnchen"], [/^(pulled|roti\w+|shredded|grilled).*chicken|\bcooked chicken$/i, "gegartes hähnchen"], [/chicken( pieces| meat)?$/i, "hähnchenfleisch"], [/\bturkey (breast|crown|steak)|^puten/i, "putenbrust"], [/\bturkey$/i, "putenfleisch"],
  [/\b(chuck|brisket|top round|round roast|roast beef|rump roast|beef roast|shank|short ribs|suadero|tri-?tip|beef for stew\w*|stew(ing)? (meat|beef))\b/i, "rinderschmorbraten"], [/\b(steaks?|mignon|sirloin|rump|onglet|arrachera|bistro)\b.*$|entrecôtes?|rumpsteaks?/i, "rindersteak"],
  [/\b(beef|rind)(fleisch|er\w*)?$|^rind(?!less)|\bbeef (strips|meat|pieces)/i, "rindfleisch"], [/\bpork (loin|cutlets?|escalopes?|chops?)|schweins?(kotelett|steak|rücken|karree)/i, "schweinekoteletts"], [/\bpork( ribs| spare ribs)|baby back|\bracks? of pork/i, "spareribs"],
  [/\bpork\b|^schwein/i, "schweinefleisch"], [/\bbacon\b|\bspeck$/i, "bacon"], [/\bpancetta|lardons|bratspeck/i, "speckwürfel"], [/\b(prosciutto|rohschinken|jamon|schinken)\b|schinken$/i, "rohschinken"], [/\bham\b/i, "kochschinken"],
  [/\bsausages?\b|bratw[uü]rst|\bsalsicc/i, "bratwürste"], [/\bsalmon\b|lachs/i, "lachsfilet"], [/\b(cod|haddock|kabeljau|skrei)\b/i, "kabeljaufilet"], [/\btuna\b/i, "thunfisch (dose)"], [/\b(white(-|\s)?fish|fish fillets?|fischfilet|basa|pangasius\w*)\b/i, "weißes fischfilet"], [/\b(shrimps?|prawns?|riesengarnelen?|garnelen\w*|crevetten)\b/i, "garnelen"], [/\bmussels?\b/i, "miesmuscheln"],
  [/\b(mozzarella)\b/i, "mozzarella"], [/\bparmesan\w*|parmigiano|grana padano/i, "parmesan"], [/\b(cheddar|jack)\b/i, "cheddar"], [/\bfett?a\b/i, "feta"], [/gouda/i, "gouda"], [/\bqueso|cheese( blend| crumbles)?$/i, "geriebener käse"], [/yogh?urt|jogh?urt/i, "joghurt"],
  [/\b(basmati)/i, "basmatireis"], [/\b(rice|reis)$|\brice (cooked|pouch)|wildreis/i, "reis"], [/\bpotato(es)?\b|kartoffeln?$/i, "kartoffeln"], [/\btomato(es)?\b|tomaten$/i, "tomaten"], [/\bsweet ?corn\b|\bcorn\b.*kernel|kernel corn/i, "mais"], [/\b(lettuce|salad leaves|mixed leaves|salatherz\w*|salad mix|field greens)\b|salate?$/i, "blattsalat"],
  [/\bmushrooms?\b|champignons/i, "champignons"], [/\b(green|red|bird'?s?|jalape\S+|serrano|fresno|scotch|habanero|thai).*(chill?i(es)?|chiles?)\b.*$|peperoncin[oi]|chilischoten?$|jalape\S+schote/i, "chilischoten"], [/\bdried.*chill?i|\bguajillo|\bpiquin|\bmorita|chiles?$/i, "getrocknete chilischoten"], [/\bbell peppers?\b|spitzpaprika|\bpeperoni$|sweet peppers/i, "paprika"],
  [/\bcoriander|cilantro\b/i, "koriander"], [/\bparsl?ey|petersilie/i, "petersilie"], [/\bfladenbrot|flatbread|\bpit(ta|a)s?\b|chapatis?/i, "fladenbrote"], [/\bbuns?$/i, "burgerbrötchen"], [/\b(bread rolls?|sandwich rolls|crusty rolls|french rolls|brötchen|brötli|bolillos?)\b/i, "brötchen"], [/brot$|\bbread$/i, "bauernbrot"], [/\bbread ?crumbs?|semmelbrösel/i, "paniermehl"],
  [/\b(spaghetti\w*|linguine|penne|rigatoni|fusilli|macaroni|pasta|teigwaren|hörnli|nudeln?|spirelli|gemelli|conchiglie|casarecce)$|(nudeln|penne|spaghetti)$/i, "nudeln"], [/\bnoodles?\b.*$/i, "eiernudeln"], [/\bwasser$|\bwater$/i, "wasser"], [/\bpfeffer$|\b(black|cracked|ground) pepper$/i, "pfeffer"], [/salz$|\bsalt$/i, "salz"], [/zucker$|\bsugar$/i, "zucker"], [/mehl$|\bflour$/i, "mehl"], [/\bwine$|\b(pinot noir|burgundy|chianti)\b/i, "rotwein"], [/\b(chardonnay|pinot grigio)\b/i, "weißwein"], [/\b(beer|ale|bier)$/i, "bier"],
];
// Hier ist das Hauptwort nicht die Zutat selbst ("chicken soup", "salmon seasoning", "taco kit")
const LOOSE_NOT = /\b(kits?|soups?|flavou?r\w*|seasoned|seasoning|stuffed|leftovers|recipe|topping\w*|bones|skins?|relish|hot dogs?|gravy|spread|dip|salad|ravioli|burrito|quesadillas?|nachos|bouillabaisse|cracklings?|roots|jam|jelly|powder|pulver|seeds?|juice|saft|paste|extract|chips?|sauce|soße|crust|crumbs?|glaze)\b/i;

/* Beiwörter, die für den Einkauf keine Rolle spielen (englisch und deutsch). Bleibt nach dem Treffer im
   Wörterbuch ein Wort übrig, das hier nicht steht, gilt die Zutat als unbekannt. */
const STOP = new Set();
const STOP_WORDS = `season bulb wenig halm halme zweiglein stängel pkt pkts kl glattblättrige glattblättrig sheet sheets very desired necessary higher-welfare welfare
a an the and or of in on with without for to from into as at by plus each about approx approximately any your choice favorite favourite preferred optional more some such
fresh freshly ripe raw cooked uncooked dry dried frozen canned tinned jarred packed heaping heaped scant level generous large medium small big jumbo extra mini tiny thin thick thinly thickly long short whole half halved quarter quartered piece chunk bite size sized
chopped finely roughly coarsely minced diced sliced slice slices grated shredded crushed peeled unpeeled deveined seeded deseeded cored trimmed cut torn julienned cubed cube mashed pressed drained rinsed squeezed melted softened soft room temp temperature cold warm hot lukewarm toasted roasted steamed boiled unsalted salted unsweetened sweetened seasoned ground
boneless skinless bone skin free range organic grass fed wild caught lean extra-lean low lower less reduced fat full nonfat non lowfat light lite sodium no salt added sugar gluten natural pure plain good quality best premium store bought homemade prepared
taste serve serving garnish garnishing topping sprinkling drizzle drizzling needed desired available note leaf leaves stalk stem sprig bunch bunches head clove rib stick spear floret wedge strip fillet filet patty link ball inch cm ounce oz g gram kg lb lbs pound can jar tin package pkg packet bag box container cup tablespoon tbsp teaspoon tsp pint quart handful pinch pinches dash knob thumb jars cans total weight thumb-sized
loosely lightly cleaned scrubbed washed picked separated divided reserved leftover day old boiling new baby young tender center centre pieces halves quarters rounds matchstick matchsticks diagonal diagonally crosswise lengthwise white green part parts only bias beaten lightly-beaten cooled chilled tightly firmly wedges round
the fit cook land chunks cubes crumbled crumble stemmed removed discarded ends stems bones skins reserved us uk metric imperial kosher style type variety brand like you can use used if not is are be it i 
kleine kleiner kleines kleinen klein große großer großes großen groß mittelgroße mittelgroßer mittelgroßes mittelgroß mittel mittlere mittlerer dicke dicker dünne dünner dünn lange langer kurze reife reifer reifes frische frischer frisches frischen frisch getrocknet getrocknete getrockneter getrocknetes gerebelt gerebelter gemahlen gemahlene gemahlener gemahlenen gerieben geriebene geriebener geriebenes gerieb gehackt gehackte gehackter gehacktes grob grobe grober fein feine feiner geschält geschälte geschälter ungeschälte geputzt geputzte geputzter gewürfelt gewürfelte geschnitten geschnittene gegart gegarte vorgegarte gekocht gekochte gekochter geröstet geröstete gerösteter tiefgekühlt tiefgefroren tk küchenfertig küchenfertige entsteint entsteinte ohne mit stein haut schale knochen kernlos kernlose bio unbehandelt unbehandelte unbehandelter weiche weich kalte kalter warm warme heiße heißer flüssig flüssiger mild milde milder leicht leichte mager magere fettarm fettreduziert fettreduzierter festkochend festkochende festkochenden vorwiegend mehligkochend mehligkochende
nach geschmack belieben zum garnieren braten frittieren anbraten bestreuen bestäuben servieren formen für die den der das dem des ein eine einer eines einige einiger etwas evtl eventuell ca circa etwa je und oder von vom zur in im am aus stück stücke stücken scheibe scheiben stange stangen stiel stiele zweig zweige blatt blätter kopf köpfe knolle knollen kolben kugel kugeln bund topf töpfchen kästchen zehe zehen dose dosen packung packungen glas flasche becher würfel würfeln streifen flöckchen röschen ringe ringen garnitur dekorieren deko arbeitsfläche gute guter hochwertig italienische italienischer beutel abgetropft gewaschen halbiert halbierte bunte bunter grüner grüne grünes gehobelt gehobelte gehobelter schwarze bestimmt gestr gestrichen gestrichene gehäuft gehäufte gehäufter el tl lake mühle xxl xl
packages cooks delallo brands fine coarse additional extra-virgin divided plus halal hothouse vine nice few several couple peeling hulled shelled unshelled tail tails off shell shells removed deboned butterflied scrub dusting frying greasing brushing marinade marinating rolling sauteing cooking sub overnight soaked ready made regular one two three four five six british unit units old el paso muir glen sargento higher welfare msc asc mature style stoned pitted juiced zested deseeded colour coloured colored mixed-colour smashed defrosted thawed sustainable sustainably sourced aufgetaut original traditional zesty microwavable organically hard soft taco-size grown aged slivered copped well stirred seedless petite snacking demi super wholemeal wholegrain multigrain fiber high calories very pack pkgs tub clear smal whole-milk instant cooking precooked pre-cooked quick quality sharp strong concentrated closed microwave warmed wholewheat wholewheat heritage heirloom echalion natural style ready-to-use weight med block free-range batch splash shaved bundle optional favorite firm sprouted giant baked calorie carb carbohydrate skim skinned favourites wheat bragg kelapo labrada annie naturals
ungesalzene ungesalzen gesalzen gesalzene würzig würziger würzige altbacken altbackene ausgelöst ausgelöste ausgelöster ausgelöstes eingelegt eingelegte eingelegter runde flache geraspelt geraspelte geraspelter blanchiert fertige gewürzt gewürzter spritzer walnussgroß walnussgroßes vortag trakaya knackiger kräftige gekühlt gekühlte passende zimmerwarm zimmerwarme zerdrückt zerdrückte gepresst gepresste gestückelt beliebige einfach einfache normale`;

/* Herkunft, Farbe, Marken, Behälter: nur im zweiten Anlauf (looseEntry) übergehen, wenn die Zutat sonst unbekannt bliebe */
const SOFT = new Set();
let softOn = false;
const SOFT_WORDS = `haas hass refined semi soft semi-soft bar brick pad breite breiter dunkles dunkle cocktail rasher rashers glass glasses mug shot shots bottle bottles pouch pouches punnet punnets loaf sprinkle squeeze drops drop twist twists grind grinds branch spring springs threads strands count real genuine imported gourmet portion portions segments shavings kernels
tranchen tranche tüte tüten päckli prise prisen tropfen messerspitze gramm liter litre ml kapseln körner spitz junger junge klare klaren trockene trockener schnitze ecken abrieb saft ungesüßte ungesüßt vollreife helles kaltgepresst kaltgepresstes neutrales neutral flavored flavoured tasting feuille
knorr mccormick progresso kroger kraft philadelphia campbell dannon oikos stonyfield frank franks redhot heinz maille kikkoman mazola barilla hellmann hellmanns rao bertolli rumba meats morena aneto finlandia patak maesri kum lee kee kewpie bumble bee newman reserve daisy arla kerrygold pillsbury daily hawesta limousin simmentaler murray river adaptablemeals coleman mrs mr philly boat boar
mexican mexico chinese japanese thai korean spanish norwegian turkish hungarian german french american vietnamese filipino indian persian alaskan alaska icelandic california canadian italienisch griechische spanische französische thüringer schweizer
red yellow brown purple rainbow rot rote roter gelbe gelb lila farbige farbiger verschiedenfarbige verschiedenfarbig multi-coloured colorful cheese käse noodle noodles nudel nudeln nature steak-style bun-size salad cooked-through sashimi-grade sushi-grade plump ripened vine-ripened vine-ripe firm-fleshed starchy waxy ridged pearled fire caned caneed deli english-style pure deviened off up isolate wrapped mixed assorted combination trimming chunky cubed flaked shaved snipped packaged regular-size`;

function shopNorm(s) {
  return String(s || "").toLowerCase().replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9%]+/g, " ").trim();
}
// Einzahl/Mehrzahl gleich machen: "tomatoes"/"tomato", "Möhren"/"Möhre", "berries"/"berry"
function stem(w) {
  w = w.replace(/y$/, "i");
  if (w.length === 4 && /[^s]s$/.test(w)) return w.slice(0, 3); // peas, eggs, pods
  while (w.length > 4 && /(s|n|e|er)$/.test(w)) w = w.replace(/(er|s|n|e)$/, "");
  return w.replace(/leav$/, "leaf");
}
function stems(s) { return shopNorm(s).split(" ").filter(Boolean).map(stem); }

const SHOP_BY_KEY = {};         // "möhren" -> Eintrag
const SHOP_PHRASES = new Map(); // "mohr" -> Eintrag
const PHRASE_WORDS = new Set();
let PHRASE_MAX = 1;
STOP_WORDS.split(/\s+/).forEach(w => stems(w).forEach(s => STOP.add(s)));
SOFT_WORDS.split(/\s+/).forEach(w => stems(w).forEach(s => SOFT.add(s)));
for (const [aisle, fresh, basic, lines] of SHOP_DICT) {
  for (const line of lines.trim().split("\n")) {
    const [head, syn] = line.split("|");
    const [names, mode, st] = head.replace(/^!/, "").split(";");
    const [one, many] = names.split("~");
    const name = many || one;
    const e = { key: name.toLowerCase(), one, name, mode, st: st ? Number(st) : null, aisle, fresh: fresh && line[0] !== "!", basic };
    SHOP_BY_KEY[e.key] = e;
    for (const p of [one, name, one.replace(/\(.*?\)/g, "")].concat((syn || "").split(","))) {
      const ss = stems(p); if (!ss.length) continue;
      const k = ss.join(" ");
      if (!SHOP_PHRASES.has(k)) SHOP_PHRASES.set(k, e);
      ss.forEach(s => PHRASE_WORDS.add(s));
      PHRASE_MAX = Math.max(PHRASE_MAX, ss.length);
    }
  }
}

for (const key of Object.keys(SHOP_MORE)) {
  const e = SHOP_BY_KEY[key];
  if (e) for (const p of SHOP_MORE[key].split(",")) {
    const ss = stems(p), k = ss.join(" ");
    if (!k || SHOP_PHRASES.has(k)) continue;
    SHOP_PHRASES.set(k, e);
    ss.forEach(w => PHRASE_WORDS.add(w));
    PHRASE_MAX = Math.max(PHRASE_MAX, ss.length);
  }
}

// Wörter, die in jedem Fall übergangen werden dürfen: Zahlen, "2%", Beiwörter
function skippable(w) { return STOP.has(w) || (softOn && SOFT.has(w)) || /\d/.test(w); }

function matchWords(words) {
  for (let len = Math.min(PHRASE_MAX, words.length); len > 0; len--) {
    for (let a = words.length - len; a >= 0; a--) {
      const e = SHOP_PHRASES.get(words.slice(a, a + len).join(" "));
      if (e && words.every((w, i) => (i >= a && i < a + len) || skippable(w))) return { e, len };
    }
  }
  return null;
}
const LITTLE = new Set(["of", "and", "the", "or", "on", "in", "und", "oder"]);
function matchText(text) { const m = matchFull(text); return m && m.e; }
function matchFull(text) {
  const words = stems(text);
  if (!words.length) return null;
  const all = matchWords(words);
  // "ground lean beef": Beiwörter, die in keinem Wörterbucheintrag vorkommen, stören zwischen den Wörtern
  const plain = words.filter(w => !(skippable(w) && !PHRASE_WORDS.has(w)));
  const less = [plain, plain.filter(w => !LITTLE.has(w))].map(matchWords).filter(Boolean).sort((a, b) => b.len - a.len)[0];
  return less && (!all || less.len > all.len) ? less : all;
}

const HERB_FRESH = /\b(fresh|freshly|chopped|leaf|leaves|sprigs?|bunch|frische?[rs]?|gehackte?[rs]?|bund|stiele?|zweige?|topf|töpfchen|torn|blätter|stems?|blättchen|for serving|to serve|garnish)\b/i;
const HERB_DRIED = /\b(dried|dry|getrocknete?[rs]?|gerebelte?[rs]?|ground|gemahlene?[rs]?)\b/i;
const HERB_SPICE = ["oregano", "majoran"]; // ohne weitere Angabe fast immer getrocknet gemeint

/* Name für die Einkaufsliste. Gibt { key, name, e } zurück; e = Wörterbucheintrag oder null. */
const shopCache = new Map();
function shopEntry(text, unit) {
  const ck = (unit || "") + "|" + text;
  if (shopCache.has(ck)) return shopCache.get(ck);
  const res = findShopEntry(String(text || ""), unit || "");
  shopCache.set(ck, res);
  return res;
}
function findShopEntry(text, unit) {
  const given = SHOP_BY_KEY[text.toLowerCase().trim()];
  if (given && !(given.mode === "h" && unit)) return { key: given.key, name: given.name, e: given };
  if (/, getrocknet$/.test(text)) {
    const h = SHOP_BY_KEY[text.toLowerCase().replace(/, getrocknet$/, "")];
    if (h && h.mode === "h") return driedHerb(h.name);
  }
  let flat = text.replace(/\([^()]*\)?/g, " ").replace(/\s+/g, " ").trim() || text;
  // "water for the rice", "beans drained but not rinsed", "2% yogurt instead of sour cream"
  flat = flat.replace(/\s+(for (the|your|my|serving|garnish|frying|cooking|extra|sprinkling|topping)|instead of|but|in (their|its|the|own|juice)|with (their|its|the|stone|skin)|and (their|its)|from (the|a|\d|can|sustainable)|roughly|adjust|add more|to (serve|taste|garnish|cook|drizzle))\b.*$/i, "").trim() || flat;
  let e = null;
  // "fat from canned pork", "juice from can": gemeint ist nicht die Zutat dahinter
  if (/^(fat|broth|juice|liquid|water) from\b/i.test(flat)) return { key: "~" + shopNorm(flat), name: flat, e: null };
  // Gemüsemischungen ("Karotte, Brokkoli, Babymais") bleiben ein Posten
  const mix = flat.split(",").map(p => matchText(p));
  if (mix.length > 2 && !/\b(or|oder)\b/i.test(flat) && mix.every(Boolean) && new Set(mix).size > 2) return { key: "~" + shopNorm(flat), name: flat, e: null };
  // zuletzt mit Klammerinhalt: "boneless (skinless chicken breasts, cut into pieces)"
  const tries = [flat.split(/[,;–]| - /)[0], flat.replace(/[,;]/g, " ")];
  // "carrots very finely chopped", "onion cut into wedges": Zubereitung ohne Komma dahinter
  const cut = flat.replace(/^(.+?)\s+(very|finely|roughly|thinly|coarsely|chopped|sliced|diced|cut|quartered|halved|peeled|drained|pulled|broken|trimmed|wilted|warmed|soaked|whisked|made with|such as|like|depending|split|snipped|bashed|dressed|cubed|crumbled|removed|spiralized|leaves (stripped|wilted)|deseeded|swirled|plus)\b.*$/i, "$1");
  if (cut !== flat) tries.push(cut);
  if (stems(flat).every(skippable)) tries.push(text.replace(/[()]/g, " ").split(",")[0]);
  for (const t of tries) {
    e = matchText(t) || alternatives(t);
    if (e) break;
  }
  if (!e && !SPICE_MIX.test(flat) && !/würzsalz/i.test(flat)) {
    softOn = true;
    try { e = looseEntry(text, flat); } finally { softOn = false; }
  }
  if (e && e.key === "passierte tomaten" && /\bpur[eé]e\b/i.test(text) && (unit === "EL" || unit === "TL")) e = SHOP_BY_KEY["tomatenmark"];
  if (e && /brühe$/.test(e.key) && /\b(instant|powder)\b/i.test(text) && ["TL", "EL", "g"].includes(unit)) e = SHOP_BY_KEY["brühpulver"];
  if (e && e.key === "stückige tomaten" && /\b(fresh|frische?)\b/i.test(text)) e = SHOP_BY_KEY["tomaten"];
  if (e && e.key === "paprika" && /\bpaprika\b/i.test(flat) && (unit === "TL" || unit === "EL" || unit === "Prise" || unit === "Msp")) e = SHOP_BY_KEY["paprikapulver"];
  // "Gewürzmischung „Hello Paprika“", "aussie spice blend": Name behalten, aber als Gewürz führen
  if (!e && SPICE_MIX.test(flat) && !/\b(sauce|dip|chicken|beef|reis|rice)\b/i.test(flat)) return spiceMix(plainName(flat));
  if (!e) {
    const name = plainName(flat);
    // nur Beiwörter ohne Zutat ("large", "for serving") sagen nichts
    const key = stems(name).filter(w => !STOP.has(w)).join(" ") || shopNorm(name);
    return { key: "~" + key, name, e: null };
  }
  if (e.mode === "h" && !HERB_FRESH.test(text) &&
      (HERB_DRIED.test(text) || unit === "TL" || unit === "Prise" || (HERB_SPICE.includes(e.key) && unit !== "Bund" && unit !== "Handvoll"))) return driedHerb(e.name);
  if (e.mode === "h" && HERB_DRIED.test(text)) return driedHerb(e.name);
  return { key: e.key, name: e.name, e };
}
/* Zweiter Anlauf für ungewohnt geschriebene Zutaten: Klammerinhalt, Zubereitung und Zusätze weglassen, zuletzt die Muster aus LOOSE. */
const TAIL_WORDS = /^(.+?)[\s,]+(?:to|for|zum|zur|nach|aus|von|vom|with|mit|in|like|such|like|dissolved|combined|mixed|seeds?|skins?|rind|crusts?|strings?|needles?|leaves|woody|whole|top|bone|pods?|juiced?|zested?|patted|left|each|about|around|until|we|see|trimmed|cleaned|washed|rinsed|blanched|boned|stripped|slit|scored|seasoned|softened|sifted|soaked|poached|jointed|blended|tossed|thoroughly|gently|lengthways|spatchcocked|hulled|heated|butterflied|separated?|x|ø|plus|note|\\+|\\*|=|;|~|-)(?=\s|$|\d).*$/i;
function looseEntry(text, flat) {
  let t = text.replace(/[®™“”"]/g, " ").replace(/\s+/g, " ").trim();
  if (/^[\s\d%.]*(or|see|if|use|visit)\b/i.test(t)) return null;
  // "Petersilie & Minze": gemischte Kräuter
  const pair = flat.split(/\s*(?:&|\band\b|\bund\b)\s*/i).map(matchText);
  if (pair.length > 1 && pair.every(p => p && p.mode === "h")) return SHOP_BY_KEY["gemischte kräuter"];
  // "4 medium (32 ounces zucchinis, cut in half)", "boneless (, skinless chicken breast)": die Zutat steht in der Klammer
  const own = t.replace(/\(.*$/, "").trim(), tries = [];
  if (!own || stems(own).every(skippable)) {
    const inner = t.replace(/[()]/g, " , ");
    for (const p of inner.split(",")) if (p.trim() && !stems(p).every(skippable)) { tries.push(p); break; }
  }
  t = flat.replace(/[®™“”"„]/g, " ").replace(/^[^\p{L}\d%]+|[\s)*:;.]+$/gu, "").replace(/^(x\s*)?[\d.,–\/-]*\s*(ml|g|kg|cm|oz|l|pk\.|geh\. tl|döschen|tb\.|%\s*(fat|lean)?)\s+(thick\s+)?/i, "")
    .replace(/^make [\d½¼¾\/ ]+(tbsp|tsp)\s+/i, "").replace(/\s+/g, " ").trim();
  tries.push(t, t.split(",")[0]);
  let cut = t;
  for (let n = 0; n < 3; n++) { const m = cut.match(TAIL_WORDS); if (!m) break; cut = m[1]; tries.push(cut); }
  for (const p of tries) {
    const e = matchText(p) || (p.length < 60 && alternatives(p));
    if (e) return e;
  }
  for (const p of tries) {
    const q = p.trim();
    if (q.length > 60 || q.split(" ").length > 7) continue;
    const l = LOOSE_SAUCE.find(x => x[0].test(q)) || (!LOOSE_NOT.test(q) && LOOSE.find(x => x[0].test(q)));
    if (l) return SHOP_BY_KEY[l[1]] || null;
  }
  return null;
}
const SPICE_MIX = /gewürzmischung|gewürzsalz|würzsalz|\b(seasoning|spice (mix|blend)|seasoning blend|masala|masala powder|dukkah|togarashi)\b/i;
function spiceMix(name) {
  const key = name.toLowerCase();
  if (!DRIED[key]) DRIED[key] = { key, one: name, name, mode: "w", st: 3, aisle: "gewuerz", fresh: false, basic: true };
  return { key, name, e: DRIED[key] };
}
const DRIED = {};
function driedHerb(name) {
  const key = name.toLowerCase() + ", getrocknet";
  if (!DRIED[key]) DRIED[key] = { key, one: name + ", getrocknet", name: name + ", getrocknet", mode: "w", st: 1, aisle: "gewuerz", fresh: false, basic: true };
  return { key, name: DRIED[key].name, e: DRIED[key] };
}
// "chicken or vegetable broth" -> chicken broth; "parsley or cilantro" -> parsley
function alternatives(t) {
  if (t.length > 80 || /\b(toppings?|options|enjoy)\b/i.test(t)) return null; // Aufzählung, keine einzelne Zutat
  t = t.replace(/\bw\/\s*/gi, "with ");
  if (/shallot/i.test(t) && /scallion|green onion/i.test(t)) return SHOP_BY_KEY["frühlingszwiebeln"]; // australisch: shallots = Lauchzwiebeln
  const parts = t.split(/\s+(?:or|oder|and\/or|bzw\.?)\s+|\s*\/\s*/i).map(s => s.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  // "ground pork or sausage": der erste Teil ist schon ein vollständiger Name
  const alone = matchFull(parts[0]);
  if (alone && alone.len > 1) return alone.e;
  const last = parts[parts.length - 1].split(" ");
  for (let n = Math.min(2, last.length); n > 0; n--) {
    const e = matchText(parts[0] + " " + last.slice(-n).join(" "));
    if (e) return e;
  }
  for (const p of parts) { const e = matchText(p); if (e) return e; }
  return null;
}
// Unbekannte Zutat: Originalname ohne Anhängsel und ohne führende Beiwörter
function plainName(s) {
  let n = s.split(",")[0].replace(/^[\s*•·–-]+|[\s*:.–-]+$/g, "").trim();
  if (!stems(n).some(w => !skippable(w))) n = s.replace(/[\s*:.,–-]+$/g, "").trim();
  const words = n.split(" ");
  while (words.length > 1 && stems(words[0]).every(w => skippable(w))) words.shift();
  return words.join(" ");
}

// ------------------------------------------------------------------ Zutatenlisten der Quellen bereinigen

const U_WORD = "(?:cups?|tablespoons?|tbsps?|tbs|teaspoons?|tsps?|oz|ounces?|lbs?|pounds?|g|kg|ml|cans?|cloves?|el|tl|dosen?|bund|zehen?)";
const N_WORD = "(?:\\d+\\s+\\d+\\/\\d+|\\d+\\s*[½⅓⅔¼¾⅛]|\\d+\\/\\d+|\\d+(?:[.,]\\d+)?|[½⅓⅔¼¾⅛])";
const AMOUNT = new RegExp("(?:^|\\s)(" + N_WORD + ")\\s*" + U_WORD + "\\b\\.?(?=\\s)", "gi");
const NOTE_LINE = /^\W*(notes?|tips?|swaps?|veg swap|plant swap|substitut\w*|subs?|i (used|recommend)|you can|use your|your choice|get while|if (your|you)|remember|lower carb|store bought|or|instructions?|equipment)\b(?!\s*(sauce|bean))/i;
const NOTE_TAIL = /\s*[*(]?\b(notes?:|tips?:|swaps?:|swap –|substitut\w*:?|sub:|i (used|recommend)|you can (use|also)|get while|remember for|to reduce fat).*$/i;
const HEAD_WORD = /^\s*(optional( for added flavou?r)?|(for )?(the )?garnish(es)?|to serve|for serving|toppings?|plus|seasonings?|spices)\b\s*[:–-]*\s*/i;
const GLUED = new RegExp("^\\s*(" + N_WORD + "(?:\\s*[-–]\\s*" + N_WORD + ")?)\\s*(lbs?|oz|g|kg|ml|cups?|tbsp|tsp)\\b\\.?\\s*", "i");
const SIZE = "(?:kleine[rs]?|große[rs]?|mittelgroße[rs]?|small|large|medium|big|very|tightly|loosely|lightly|firmly|heaping|heaped|rounded|scant|level|packed|gehäufte[rs]?|gestrichene[rs]?|gestr\\.?|generous|\\(?~?\\d+(?:[.,]\\d+)?[- ]?(?:oz|ounces?|g|ml)\\.?\\)?|[-–])";
const LATE_UNIT = new RegExp("^(?:" + SIZE + "\\s*)+(cans?|jars?|tins?|dosen?|gläser|glas|bund|bunch(?:es)?|pinch(?:es)?|cloves?|zehen?|el|tl|tablespoons?|tablepsoons?|tbsp|teaspoons?|tsp|packages?|packung(?:en)?|handfuls?|cups?)\\b\\.?\\s*(?:of\\s+)?", "i");

// falsch gelesene Umlaute der Quelle: "jalapeÃ±o" -> "jalapeño"
function unbreak(t) {
  if (!/[\u00c2\u00c3\u00e2\u2044]/.test(t)) return t;
  return t.replace(/\u2044/g, "/") // "1\u20442" -> "1/2"
    .replace(/[\u00c2-\u00f4][\u0080-\u00bf]+/g, m => { try { return decodeURIComponent(escape(m)); } catch (e) { return m; } })
    .replace(/\u00c3(?= )/g, "à").replace(/\u00c2(?=\s|$)/g, "");
}
const EXTRA_UNIT = /^(ozs|units?|sachets?|cartons?|pots?|pouch(es)?|packets?|pkts?|punnets?|bottles?|box(es)?|containers?|bags?|packungen|bunde|pkgs|pks|packs|drizzle|splash|knob|bunch\(es\)|milliliters?|millilitres?|litres?|liters?|pints?|quarts?)\b/i;
const HEADING = /^\W*(for |für )?(the |den |die |das )?(\S+ ){0,3}\S+\s*:\s*$|^\W*(for the |the )?(sauce|dressing|marinade|garnish|toppings?|to serve|for serving|serving|slices|pieces|assembly|filling|rub|salad)\W*$/i;
const TOOLS = /\b(tongs|thermometer|foil|kitchen string|cooking string|skewers|parchment|baking paper|toothpicks?|oven|slow cooker liner|can opener|sieve|mixing bowl|masher|box grater|fish slice|chopping board|scissors|measures|spoon|frying pan|pizza cutter|chimney starter|briquettes|lighter cubes|roaster|wood ?chips|applewood chips|gloves|griddle press|weber|slow cooker|check labels|backpapier|alufolie|küchengarn)\b/i;
const UTENSIL = /^((large|small|long|wooden|bamboo|metal|heavy|duty|pieces?|sheets?|of|aluminum|aluminium|stück|bogen|or)[ -]+)*(toothpicks?|foil|tin ?foil|parchment|baking paper|backpapier|alufolie|küchengarn|zahnstocher|kitchen (string|twine)|(metal|wooden|bamboo) skewers?)\b/i;
const TOOL_LINE = /^(\S+ )?(timer|clip|blender|boning knife|cutting board|kitchen (brush|twine)|baking sheet|cedar plank|untreated cedar plank|charcoal|cheesecloth|microplane grater|klarsichtfolie|nudelmaschine|paper towels|needle and sewing thread|(gallon sized )?sealable plastic bags|wide mouth jars?|flat metal skewers|oven-ready tray|oak|cotton kitchen towels|feet kitchen twine)$/i;
// Hinweise statt Zutaten: "Slice diagonally and cut into 1.5-inch pieces", "desired"
const STEP_LINE = /^(slice|cut|divide|bring to|reduce calories|sure to|toss in|enjoy with|choose|read labels|visit|add salt|highly recommend|following|get low|there is no equal|remaining|everything|nothing|optional|overnight)\b(?!.*\b(cheese|bread|steak)$)/i;
const TBSP_ABBR = /^([\d\s.\/½¼¾⅓⅔]*[\d½¼¾⅓⅔])\s*T\.?\s+(?=[A-Za-z])/; // "2 T of black pepper"
const CUP_ABBR = /^([\d\s.\/½¼¾⅓⅔]*[\d½¼¾⅓⅔])\s*c\.?\s+(?=[a-z])/; // "1/2 c flour"
function reparse(t) {
  // "14oz shrimp", "1½ cups rice" -> mit Leerzeichen, damit Menge und Einheit erkannt werden.
  // "2 tsp starch + 1 tbsp water", "flour + more for dusting" -> nur die eigentliche Zutat
  // "2 x 400g cans beans" -> 2 Dosen, "2 x 200 g steaks" -> 400 g
  t = unbreak(String(t)).replace(/^([\d\s.,\/½¼¾⅓⅔-]*)([a-z]+)\((?:s|es)\)/i, "$1$2").replace(/\(s\)|\((n|e|en)\)/g, "")
    // "1/2 cup from 1 package (7 oz) cheese"
    .replace(/\bfrom \d+ (package|bottle|can|jar|container|box|bag)s?\s*(\([^)]*\))?\s*/i, "");
  const x = t.replace(/^½(?=\s*x)/, "0.5").replace(/^¼(?=\s*x)/, "0.25").match(/^(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)(?:\s*-\s*\d+(?:\.\d+)?)?\s*(g|ml|kg|oz)\b\s*(cans?|tins?|jars?|dosen?|gläser|packs?|packets?|packungen)?\b/i);
  const s = x ? (x[4] ? x[1] + " " + x[4].replace(/^packs?$/i, "package") + " " : x[1] * x[2] + " " + x[3] + " ") + t.replace(/^½(?=\s*x)/, "0.5").replace(/^¼(?=\s*x)/, "0.25").slice(x[0].length) : t;
  const p = parseIngredient(s.replace(CUP_ABBR, "$1 cups ").replace(TBSP_ABBR, "$1 tbsp ").replace(/^(\d+)\s*-\s*(?=(oz|ounces?|pounds?|lbs?)\b)/i, "$1 ").replace(/(\d)([½⅓⅔¼¾⅛])/g, "$1 $2").replace(GLUED, "$1 $2 ")
    .replace(/\s*(\+|(mixed|cooked) with|steamed in)\s.*\b(water|broth|more|extra)\b.*$/i, ""));
  p.t = t;
  return p;
}
/* Manche Quellen schreiben die Menge hinter die Zutat: "Chicken, boneless, 12oz", "garlic - 2 cloves minced",
   "Rice: 2 cups cooked", "tomato paste (use 2 Tbsp)", "beef, minced, FMC, EU, 250g Rinderhackfleisch, EU, 250g".
   Ohne Menge am Anfang wird sie von dort gelesen. Gibt null zurück, wenn nichts Eindeutiges dasteht. */
const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const BACK_NUM = "(" + N_WORD + ")(?:\\s*(?:-|–|to|bis)\\s*" + N_WORD + ")?";
const BACK_UNIT = "(cups?|tablespoons?|tbsps?|teaspoons?|tsps?|oz|ounces?|lbs?|pounds?|grams?|gramm|g|kg|ml|l|cloves?|slices?|el|tl)";
const BACK_AMOUNT = new RegExp("(?:^|[\\s(,:])" + BACK_NUM + "\\s*" + BACK_UNIT + "(?![a-zäöü])", "i");
const BACK_COUNT = new RegExp("^(.{2,}?)(?:\\s+[-–]|\\s*:|,)\\s+" + BACK_NUM + "(?:\\s*ct\\b|(?=\\s+[a-z])(?!\\s*(?:inch|cm|mm|min|x)\\b)|$)", "i");
const BACK_SKIP = /\b(per (person|bowl|serving)|pro person|see (note|recipe|step)|note \d|serve with|following|portions?|purchased|recipe|zubereitung|type \d)\b|\d\s*(cm|inch|%)/i;
function amountBehind(raw) {
  // "Two 4-6 oz salmon fillets", "One, 300 grams chicken breast": Stückzahl als Wort vor dem Gewicht
  const w = raw.match(new RegExp("^(one|two|three|four|five|six)\\b,?\\s+" + BACK_NUM + "[\\s-]*(oz|ounces?|lbs?|pounds?|grams?|g)\\b\\.?\\s*(.+)$", "i"));
  if (w) return withAmount(raw, NUM_WORDS[w[1].toLowerCase()] * parseNum(w[2]), w[3], w[4].replace(/^\([^)]*\)\s*/, ""));
  // "Six 8-inch flour tortillas"
  const s = raw.match(/^(two|three|four|five|six)\s+(\d+[\s-]*inch\s+)?(.+)$/i);
  if (s) return withAmount(raw, NUM_WORDS[s[1].toLowerCase()], "", s[3]);
  if (BACK_SKIP.test(raw)) return null;
  const m = raw.match(BACK_AMOUNT);
  // "celery sticks, 1/2 cup blue cheese dressing": die Menge gehört zur nächsten Zutat
  const next = m && /,\s*$/.test(raw.slice(0, m.index + 1)) && !/^(g|kg|oz|ounces?|ml)$/i.test(m[2]) && /^\s+[a-z]/i.test(raw.slice(m.index + m[0].length));
  if (m && !next && !/^utensils/i.test(raw)) {
    const name = raw.slice(0, m.index).replace(/\b(about|approx\.?|approximately|around|use|ca\.?|we used|needs?)\s*$/i, "").replace(/[\s,(:–-]+$/, "").trim();
    // Marley Spoon: interne Kürzel vor dem Namen
    const clean = name.replace(/^(OP\b|NOTUSE_|STOCK\b|CW ?\d+|\s|-)+(?=[a-z])/i, "").trim();
    const open = clean.match(/\s*\(([^()]*)$/); // angefangene Klammer: "Olive oil (about", aber keine Zutatenliste darin
    if (open && /\d/.test(open[1])) return null;
    if (clean.length > 2) return withAmount(raw, parseNum(m[1]), m[2], (open ? clean.slice(0, open.index) : clean).split(" - ")[0].trim(), /[-–:,]\s*$/.test(raw.slice(0, m.index + 1)));
  }
  const c = raw.match(BACK_COUNT);
  if (c && !/\([^)]*\d/.test(c[1])) return withAmount(raw, parseNum(c[2]), "", c[1].trim() + (/^\s*boneless\b/i.test(raw.slice(c[0].length)) ? " boneless" : "")); // "Chicken: 2 boneless" ist kein ganzes Huhn
  return null;
}
// sure: die Menge steht klar abgetrennt, dann darf die Zutat auch unbekannt sein
function withAmount(t, q, unit, n, sure) {
  const u = unit ? ING_UNITS[unit.toLowerCase()] || ING_UNITS[unit.toLowerCase().replace(/s$/, "")] : ["", 1];
  if (!u || !(q > 0) || !(sure || shopEntry(n, u[0]).e)) return null;
  return { t, q: Math.round(q * u[1] * 100) / 100, u: u[0], n, k: normalizeName(n) };
}
function fixIngredient(i) {
  if (!i || i.pcs != null) return i;
  let x = i;
  const raw = unbreak(String(i.t || i.n || "")).replace(/\s+/g, " ").trim();
  let t = raw.replace(NOTE_TAIL, "").trim() || raw;
  if (/^[\d\s.,\/½¼¾⅓⅔]*\w*$/.test(t)) t = raw;
  if (HEAD_WORD.test(t) && t.replace(HEAD_WORD, "").trim().length > 2) t = t.replace(HEAD_WORD, "").trim();
  // "2% Greek yogurt": der Fettgehalt ist keine Menge
  if (/^\d+([.,]\d+)?\s?%/.test(t) && i.q != null) { const n = t.replace(/^\d+([.,]\d+)?\s?%\s*/, ""); return { t: raw, q: null, u: "", n, k: normalizeName(n) }; }
  // "ca. 200 g Mehl", "evtl. etwas Öl", "je 1 Bund Petersilie"
  // "2-6 ounce filets salmon": zwei Stück zu je 6 oz, keine Spanne
  t = t.replace(/^([1-9]) ?- ?([4-9]|1\d)[ -]?(oz|ounces?)\b\.?(?=(?:\s+\S+){0,5}?\s+(filets?|fillets?|steaks?|breasts?|chops?)\b)/i, "$1 x $2 oz");
  const lead = t.replace(/^(?:(?:ca|circa|etwa|evtl|eventuell|je|about|approx|approximately|~|≈)\.?\s*)+(?=[\d½¼¾⅓⅔])/i, "");
  // "juice from 1/2 lemon", "zest of 2 limes", "Saft einer halben Limette(n)"
  const j = lead.match(/^(?:the\s+)?(?:juice|zest|saft|schale|abrieb)(?:\s+(?:and|und|&)\s+(?:juice|zest|saft|schale|abrieb))?\s+(?:from|of|von|)\s*(einer halben|half an?|½ an?|an?|one|einer|\d+\s+\d+\/\d+|\d+\/\d+|[½¼¾]|\d+(?:[.,]\d+)?)\s+(.+)$/i);
  if (j) {
    const w = j[1].toLowerCase();
    const q = /halben|half|½ a/.test(w) ? 0.5 : /^(an?|one|einer)$/.test(w) ? 1 : parseNum(j[1]);
    const n = j[2].replace(/\(n\)/g, "").trim();
    return { t: raw, q, u: "", n: n + (/^zest|^schale|^abrieb/i.test(lead) ? " (Schale)" : " (Saft)"), k: normalizeName(n) };
  }
  if (t !== raw || EXTRA_UNIT.test(i.n || "") || unbreak(String(i.t || "")) !== String(i.t || "") || /\bfrom \d+ (package|bottle|can|jar|container|box|bag)/i.test(raw) || lead !== t || (GLUED.test(lead) && !i.u) || /^[\d½¼]+\s*x\s*\d/i.test(lead) || CUP_ABBR.test(lead) || TBSP_ABBR.test(lead) || /^\d+\s*-\s*(oz|ounce|pound|lb)/i.test(lead) || /^\d[½⅓⅔¼¾⅛]/.test(lead) || /\+ \d.*water|(mixed|cooked) with|steamed in|\+ (more|extra)/i.test(i.n || "") || /^\d/.test(i.n || "") || (/^\s*\d+\s+\d+\/\d+\s/.test(raw) && i.q === parseInt(raw))) {
    x = reparse(lead);
    if (lead !== raw) x.t = raw;
  }
  // "1 kleine Dose Mais", "2 (15 oz) cans beans", "1 gehäufter TL Mehl"
  if (x.q == null && x.u === "Bund") x = Object.assign({}, x, { q: 1 });
  const m = !x.u && (x.q != null || /^\S+ (bunch|bund)\b/i.test(x.n)) && String(x.n).match(LATE_UNIT);
  if (m) {
    const u = ING_UNITS[m[1].toLowerCase().replace("tablepsoon", "tablespoon").replace(/^(bunche|pinche|handful)s$/, "$1").replace(/^bunche$/, "bunch").replace(/^pinche$/, "pinch").replace("gläser", "glas")];
    const n = String(x.n).slice(m[0].length).trim();
    if (u && n) x = Object.assign({}, x, { q: Math.round((x.q == null ? 1 : x.q) * u[1] * 100) / 100, u: u[0], n, k: normalizeName(n) });
  }
  if (x.q == null) x = amountBehind(raw) || x;
  // "1 3-pound beef roast", "2 (6-ounce) salmon fillets": das Gewicht gilt pro Stück
  const each = !x.u && x.q != null && x.q <= 12 && String(x.n).match(/^\(?(\d+(?:[.,]\d+)?|\d+\s*[½¼¾]|\d+[- ]\d+\/\d+)(?:\s*(?:-|–|to)\s*\d+(?:[.,]\d+)?)?[\s-]*(lbs?|pounds?|oz|ounces?)\b\.?\)?\s*(?!\d)(.+)$/i);
  if (each) {
    // "6 (2 lbs) chicken drumsticks", "2 16 oz total chicken breasts": Gesamtgewicht, nicht pro Stück
    const all = /^total\b/i.test(each[3]) || (x.q > 1 && /^(lb|pound)/i.test(each[2]));
    const w = parseNum(each[1].replace(/(\d)([½¼¾])/, "$1 $2").replace(/[- ](?=\d+\/)/, " "));
    // Tippfehler wie "1 160oz bag" und Einmachgläser bleiben Stückzahlen
    if (!/^o/i.test(each[2]) || w <= 64) x = withAmount(x.t, w * (all ? 1 : x.q), each[2], each[3].replace(/^each\)\s*/i, ""), !/\bjars?$/i.test(each[3])) || x;
  }
  // "3 cm Ingwer", "1-inch piece ginger", "10cm cucumber": eine Länge, keine Stückzahl
  const len = !x.u && x.q != null && String(x.n).match(/^\W*(cm|inch(?:es)?|mm)\b\W*(?:(?:long|thick|piece|pieces|knob|chunk|stück|of|a)\b\W*)*/i);
  if (len) {
    const n = String(x.n).slice(len[0].length).trim() || x.n, cm = x.q * (/^i/i.test(len[1]) ? 2.5 : /^m/i.test(len[1]) ? 0.1 : 1);
    const g = /ginger|ingwer|galang/i.test(n) ? 6 : /turmeric|kurkuma/i.test(n) ? 4 : /cucumber|gurke/i.test(n) ? 13 : /leek|lauch|daikon|rettich/i.test(n) ? 12 : 0;
    x = g ? Object.assign({}, x, { q: Math.round(cm * g), u: "g", n, k: normalizeName(n) })
      : Object.assign({}, x, { q: /cinnamon|zimt/i.test(n) ? 1 : null, n, k: normalizeName(n) });
  }
  if (!x.k && x.n) x = Object.assign({}, x, { k: normalizeName(x.n) });
  return missingUnit(x);
}
/* Manche Quellen (HelloFresh UK/AU) lassen das "g" weg: "240 British Beef Mince". Als Stückzahl gelesen
   wären das 36 kg. Große Zahlen ohne Einheit sind Gramm bzw. ml, außer bei kleinen Stücken ("24 shrimp"). */
function missingUnit(x) {
  if (x.u === "Stk" && x.q >= 60 && /^\s*\d+\s*units?\b/i.test(x.t || "")) x = Object.assign({}, x, { u: "" }); // "450 unit Lamb Roasting Joint"
  if (x.u || x.q == null || x.q < 10 || x.pcs != null) return x;
  const e = shopEntry(x.n || x.t).e;
  const small = e && e.st && e.st <= 100 && e.mode !== "d";
  if (x.q < (!e || small ? 60 : e.mode === "s" ? 25 : 15) && !(e && (e.mode === "l" || e.mode === "w"))) return x;
  return Object.assign({}, x, { u: e && e.mode === "l" ? "ml" : "g" });
}

function amountsIn(t) { return (t.replace(/\([^()]*\)/g, m => " ".repeat(m.length)).match(AMOUNT) || []).length; }
// "Sauce: 1 tbsp honey 2 tsp soy sauce …" an jeder Menge trennen
function splitBlock(t) {
  const flat = t.replace(/\([^()]*\)/g, m => "\u0001".repeat(m.length));
  const cuts = [];
  let m; AMOUNT.lastIndex = 0;
  while ((m = AMOUNT.exec(flat))) cuts.push(m.index);
  AMOUNT.lastIndex = 0;
  return cuts.map((c, n) => t.slice(c, cuts[n + 1]).trim());
}

const GENERIC = stems("mushroom pepper oil sauce powder");

/* Bereinigt eine Zutatenliste. Mehrfach aufrufen ändert nichts weiter. */
function cleanIngredients(list) {
  const src = [];
  for (const i of (list || []).filter(Boolean)) {
    // Dieselbe Zeile mehrmals hintereinander: von früheren Läufen aufgeteilte Paare, wieder zu einer Zeile machen
    const last = src[src.length - 1];
    if (last && i.t && last.t === i.t) src[src.length - 1] = reparse(i.t); else src.push(i);
  }
  const text = src.map(i => String(i.t || i.n || "").replace(/\s+/g, " ").trim());
  const out = [];
  for (let a = 0; a < src.length; a++) {
    const t = text[a];
    if (!t && !src[a].n) continue;
    // Folgen dieselben Zutaten noch einmal einzeln? Dann bleibt nur, was vor der ersten davon steht.
    let pos = -1, first = -1, kids = 0;
    for (let b = a + 1; b < src.length; b++) {
      const c = text[b];
      if (c.length < 4 || c.length >= t.length) break;
      let at = t.indexOf(c, Math.max(pos, 0));
      if (at < 0 || (at > 0 && /[^\s(–-]/.test(t[at - 1]))) break;
      if (first < 0) first = at;
      pos = at; kids++;
    }
    let item = src[a];
    if (kids && first > 0) {
      const own = t.slice(0, first).replace(/[\s:–(-]+$/, "").trim();
      const hasQty = /^\W*[\d½¼¾⅓⅔]/.test(own);
      const known = own && !!shopEntry(reparse(own).n).e;
      if (!hasQty && (kids > 1 || !known) && (kids > 1 || amountsIn(t) || NOTE_LINE.test(text[a + 1]) || HEAD_WORD.test(own + " "))) continue; // nur eine Überschrift
      if (known) item = reparse(own);
      // Verschachtelte Zeile hinter einer Menge ist eine Alternative: "1 tbsp olive oil / avocado oil",
      // "6 sprigs fresh thyme / 1.5 tsp dried thyme". Nur die erste zählt.
      if (known && hasQty && kids === 1) {
        const alt = text[a + 1], w = stems(own);
        if (!/^\W*[\d½¼¾⅓⅔]/.test(alt) || stems(reparse(alt).n).some(x => !skippable(x) && !GENERIC.includes(x) && w.includes(x))) {
          out.push(...splitPair(fixIngredient(item))); a++; continue;
        }
      }
    } else if (amountsIn(t) >= 3 && !NOTE_LINE.test(t)) {
      splitBlock(t).forEach(p => out.push(fixIngredient(reparse(p))));
      continue;
    }
    if (NOTE_LINE.test(t) && src[a].pcs == null) continue;
    if (UTENSIL.test(src[a].n || "")) continue; // "32 wooden toothpicks"
    if (src[a].q == null && (HEADING.test(t) || TOOLS.test(t))) continue;
    const x = fixIngredient(item);
    const nm = String(x.n || "").replace(/[()]/g, " ").trim();
    if (TOOL_LINE.test(nm) || !/\p{L}/u.test(nm)) continue; // "50g /": Rest einer zerrissenen Zeile
    if (x.q == null && /^\W*((optional|your favou?rite|prepared|for the) )*(toppings?|sauce)( as desired.*| \(.*)?\W*$/i.test(t)) continue;
    if (x.q == null && !shopEntry(x.n || "", x.u).e && (STEP_LINE.test(nm) || !stems(nm).some(w => !STOP.has(w) && !/^\d+$/.test(w)))) continue;
    out.push(...splitPair(x));
  }
  return out;
}
// "Salz und Pfeffer", "sea salt & pepper to taste", "Dill/Petersilie" sind zwei Zutaten
// Text einer abgeteilten Zutat: "½ tsp salt and pepper" -> "½ tsp salt". Muss für sich allein wieder dieselbe Menge ergeben.
function partText(i, p, half) {
  if (i.q == null) return p;
  const q = half ? i.q / 2 : i.q;
  return Math.round(q * 100) / 100 + " " + (i.u ? i.u + " " : "") + p;
}
function splitPair(i) {
  if (i.pcs != null) return [i];
  // "2 tsp EACH garlic powder, onion powder and oregano": jede davon mit derselben Menge
  const each = i.q != null && String(i.n || "").match(/^each:?\s+(.+)$/i);
  if (each) {
    const list = each[1].replace(/\([^()]*\)/g, " ").split(/\s*(?:,|&|\band\b)\s*/i).map(s => s.trim()).filter(Boolean);
    if (list.length > 1 && list.every(p => shopEntry(p).e)) return list.map(p => ({ t: partText(i, p), q: i.q, u: i.u, n: p, k: normalizeName(p) }));
  }
  const n = String(i.n || "");
  const sp = /\b(salt|salz)\b/i.test(n) && /\b(pepper|pfeffer)\b/i.test(n);
  const herbs = !sp && !/\d\/\d/.test(n) && n.split("/").length === 2 && n.split("/").every(p => { const x = shopEntry(p).e; return x && x.mode === "h"; });
  if (!sp && !herbs && !(i.q == null && /\s(&|and|und)\s|,/.test(n))) return [i];
  const parts = n.replace(/\([^()]*\)/g, " ").split(herbs ? "/" : /\s*(?:&|,|\s(?:and|und|plus)\s)\s*/i).map(s => s.trim()).filter(Boolean);
  const known = parts.map(p => shopEntry(p).e);
  if (parts.length < 2 || known.some(e => !e) || new Set(known).size < 2) return [i];
  // "3 pounds pork shoulder, rubbed with salt and pepper": die Menge gilt nur dem Fleisch
  if (sp && i.q != null && !known.every(e => e.aisle === "gewuerz")) return [i];
  return parts.map(p => ({ t: partText(i, p, herbs), q: i.q == null ? null : herbs ? i.q / 2 : i.q, u: i.u, n: p, k: normalizeName(p) }));
}

// ------------------------------------------------------------------ Einkaufsliste

// Einkaufsname einer Zutatenzeile
function shopNameOf(i) {
  let s = shopEntry(i.n || i.t, i.u);
  // "1 medium (4 oz haas avocado)": vom Namen blieb nur ein Beiwort, die Zutat steht noch in der Originalzeile
  if (!s.e && i.t && i.n && stems(i.n).every(skippable)) { const o = shopEntry(i.t, i.u); if (o.e) s = o; }
  // "1 Dose Tomaten" sind stückige Tomaten, keine frischen
  if (i.u === "Dose" || i.pu === "Dose" || /\b(canned|tinned|aus der dose)\b/i.test(i.t || "")) {
    if (s.key === "tomaten") return shopEntry("Stückige Tomaten");
  }
  return s;
}
// Schlüssel für Vorrat und eigene Preise. Nimmt auch alte Schlüssel aus früheren Versionen an ("fresh ginger").
function shopKey(k) {
  k = String(k || "");
  return k[0] === "~" ? k : shopEntry(k).key;
}
function shopLabel(k) {
  k = String(k || "");
  const e = SHOP_BY_KEY[k] || (/, getrocknet$/.test(k) ? shopEntry(k) : null);
  return e ? e.name : k.replace(/^~/, "");
}

// Gekochte Mengen auf trockene Ware umrechnen (1 Tasse gekochter Reis ≈ 1/3 roh)
const COOKED = /\b(cooked|gekochte?[rs]?|gegarte?[rs]?|steamed)\b/i;
const NOT_COOKED = /\b(uncooked|cooked with|raw)\b/i;
const GRAINS = /reis|quinoa|bulgur|couscous|nudeln|spaghetti|penne|graupen|linsen|farro/;
const CAN_UNITS = ["Dose", "Glas", "Pck", "Becher"];

// Gramm (bzw. ml) einer Zeile, für Zutaten aus dem Wörterbuch
function shopGrams(i, e, q) {
  const rule = priceRule(e.key) || {};
  const o = Object.assign({}, rule, e.st ? (e.mode === "d" ? { dose: e.st, glas: e.st, pck: e.st } : { st: e.st }) : {});
  if (e.mode === "l") {
    if (i.u === "EL") return q * 15; if (i.u === "TL") return q * 5; if (i.u === "ml") return q;
  }
  // "2 leaves red cabbage", "6 florets broccoli": einzelne Blätter und Stücke, nicht ganze Köpfe
  const max = i.u === "" || i.u === "Stk" ? smallPiece(i.k) : null;
  if (max != null) return q * Math.min(o.st || 100, max);
  let g = gramsOf(q, i.u, o);
  if (i.u !== "g" && GRAINS.test(e.key) && COOKED.test(i.t || "") && !NOT_COOKED.test(i.t || "")) g *= 0.4;
  return g;
}

/* Zählt eine Zutatenzeile (mal sc) zu einem Posten der Einkaufsliste dazu.
   Posten: { e, u, q, g, weighed, loose }: g = Summe in Gramm/ml, weighed = mindestens eine Angabe war Gewicht/Volumen. */
function addToShop(item, i, sc) {
  if (i.q == null) return;
  const e = item.e, q = i.q * sc;
  item.n = (item.n || 0) + 1;
  if (!e || e.mode === "-") { item.q = (item.q || 0) + q; return; }
  if (e.mode === "s") {
    let pieces;
    const zest = /\b(zest|rind|peel|schale|abrieb)\b/i.test(i.t || "") && ["zitronen", "limetten", "orangen"].includes(e.key);
    if (i.pcs != null && (i.pu === "" || i.pu === "Stk" || i.pu === "Zehe")) pieces = i.pcs * sc;
    else if ((i.u === "" || i.u === "Stk") && smallPiece(i.k) != null) pieces = shopGrams(i, e, q) / (e.st || 100);
    else if (i.u === "" || i.u === "Stk" || i.u === "Zehe" || i.u === "Scheibe") pieces = i.u === "Scheibe" && e.aisle === "obst" ? q / 8 : q;
    else if (zest && (i.u === "TL" || i.u === "EL")) pieces = q * (i.u === "EL" ? 3 : 1) / 2;
    else pieces = shopGrams(i, e, q) / (e.st || 100);
    if (i.u === "g") item.weighed = (item.weighed || 0) + q; else item.unweighed = true;
    item.q = (item.q || 0) + pieces;
    return;
  }
  if (e.mode === "d") {
    // "15 oz can black beans": die Zahl ist die Dosengröße
    const one = i.u === "g" && /^\W*[\d.,½¼¾\/ ]+-?\s*(g|oz|ounces?)\.?\)?[- ]*(can|tin)\b/i.test(i.t || "");
    if (one) { item.unweighed = true; item.q = (item.q || 0) + sc; return; }
    const cans = CAN_UNITS.includes(i.pu) && i.pcs != null ? i.pcs * sc : CAN_UNITS.includes(i.u) ? q : null;
    if (cans == null && !(i.u === "" || i.u === "Stk")) { item.weighed = (item.weighed || 0) + shopGrams(i, e, q); } else item.unweighed = true;
    item.q = (item.q || 0) + (cans != null ? cans : i.u === "" || i.u === "Stk" ? q : shopGrams(i, e, q) / e.st);
    return;
  }
  if (e.mode === "h") { // Bund à 25 g
    item.q = (item.q || 0) + (i.u === "Bund" || i.u === "Pck" ? q : i.u === "" || i.u === "Stk" ? q * 3 / 25 : shopGrams(i, e, q) / 25);
    return;
  }
  if (e.mode === "w") { // Teelöffel
    const tl = i.u === "TL" ? q : i.u === "EL" ? q * 3 : i.u === "ml" ? q / 5 : i.u === "Prise" || i.u === "Msp" || i.u === "Schuss" ? q * 0.1 : i.u === "Pck" ? q * 4 : i.u === "Zehe" ? q : shopGrams(i, e, q) / 2.5;
    item.q = (item.q || 0) + tl;
    return;
  }
  item.q = (item.q || 0) + shopGrams(i, e, q);
}

function roundUp(v, step) { return Math.ceil(v / step - 0.4) * step; }

/* Menge so, wie man sie im Laden braucht. Gibt { amt, name, extra } zurück. */
function shopAmount(item) {
  const e = item.e;
  if (item.q == null || !(item.q > 0)) return { amt: "", name: item.name, extra: "" };
  if (!e || e.mode === "-") {
    const whole = ["", "Stk", "Bund", "Scheibe", "Zehe"].includes(item.u);
    return { amt: fmtAmount(whole ? Math.max(1, Math.ceil(item.q - 0.1)) : item.q, item.u), name: item.name, extra: "" };
  }
  const weight = item.weighed && !item.unweighed ? "ca. " + fmtAmount(item.weighed, /milch$/.test(e.key) ? "ml" : "g") : "";
  if (e.mode === "s") { const n = Math.max(1, Math.ceil(item.q - 0.15)); return { amt: fmt(n), name: n === 1 ? e.one : e.name, extra: weight }; }
  if (e.mode === "d") { const n = Math.max(1, Math.ceil(item.q - 0.15)); return { amt: n + (n === 1 ? " Dose" : " Dosen"), name: e.name.replace(/ \(Dose\)$/, ""), extra: weight }; }
  if (e.mode === "h") { return { amt: Math.max(1, Math.ceil(item.q - 0.2)) + " Bund", name: e.name, extra: "" }; }
  if (e.mode === "w") return { amt: spoons(item.q), name: e.name, extra: "" };
  if (e.mode === "l" && item.q < 100) return { amt: spoons(item.q / 5), name: e.name, extra: "" };
  const v = item.q < 100 ? roundUp(item.q, 5) : item.q < 500 ? roundUp(item.q, 10) : roundUp(item.q, 50);
  const extra = item.pcs && item.pcsOk ? fmt(Math.ceil(item.pcs - 0.1)) + " Stück" : "";
  return { amt: fmtAmount(Math.max(5, v), e.mode === "l" ? "ml" : "g"), name: e.name, extra };
}
function spoons(tl) {
  if (tl < 0.2) return "1 Prise";
  if (tl < 3) return fmt(roundUp(tl, 0.5) || 0.5, 1).replace(/^0,5$/, "½").replace(",5", "½") + " TL";
  return fmt(Math.ceil(tl / 3 - 0.1), 1) + " EL";
}
