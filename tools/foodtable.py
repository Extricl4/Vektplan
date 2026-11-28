#!/usr/bin/env python3
"""Builds js/data/foodtable.js: (almost) every food in Matvaretabellen 2026 (Mattilsynet, NLOD licence).

Get the data:  git clone --depth 1 https://github.com/mattilsynet/matvaretabellen-deux /tmp/mvt/repo
Run:           python3 tools/foodtable.py /tmp/mvt/repo/data

Nutrition (kcal, protein, fat, carbs per 100 g) and portion sizes are Matvaretabellen's, unchanged.
FODMAP dots are Vektplan's, from Monash University guidance, worked out by the rules below:
plain foods Monash rates low -> low; foods Monash rates high -> high; anything that depends on
the portion, the recipe or the product -> check, with a short reason. Unknown -> check.
Foods already curated in tools/foodbase.py (same Matvaretabellen id) are skipped here.
Baby food (group 11) and supplements (10.10) are left out.
"""
import json, os, re, sys

DATA = sys.argv[1] if len(sys.argv) > 1 else '/tmp/mvt/repo/data'
ROOT = os.path.join(os.path.dirname(__file__), '..')
OUT = os.path.join(ROOT, 'js', 'data', 'foodtable.js')
SKIP_GROUPS = {'11', '10.10'}

# ---------- Units: Matvaretabellen portion type -> app unit (first match wins per app unit)
UNIT_OF = [
    ('stk_middels', 'piece'), ('stk', 'piece'), ('stk_stor', 'piece'), ('stk_liten', 'piece'), ('stang', 'piece'),
    ('skive', 'slice'), ('ferdig_skivet', 'slice'), ('pr_skive', 'topping'),
    ('filet', 'fillet'), ('glass', 'glass'), ('beger', 'tub'), ('kopp', 'cup'), ('porsjon', 'portion'),
    ('dl', 'dl'), ('spiseskje', 'tbsp'), ('teskje', 'tsp'), ('neve', 'handful'),
    ('boks', 'can'), ('boks_liten', 'can'), ('boks_stor', 'can'), ('kartong', 'carton'),
    ('plate', 'bar'), ('plate_middels', 'bar'), ('plate_stor', 'bar'), ('plate_liten', 'bar'),
    ('pakke', 'pack'), ('pose', 'bag'), ('pose_liten', 'bag'), ('pose_stor', 'bag'),
    ('bukett', 'floret'), ('blad', 'leaf'), ('stilk', 'stalk'), ('baat', 'wedge'), ('ring', 'ring'),
    ('fedd', 'clove'), ('terning', 'cube'),
]
# Which unit is the default (amount 1), in order of preference.
DEFAULT_ORDER = ['piece', 'slice', 'fillet', 'glass', 'tub', 'bar', 'can', 'cup', 'portion', 'topping', 'dl', 'tbsp', 'handful', 'floret', 'leaf', 'stalk', 'wedge', 'tsp', 'clove', 'pack', 'bag', 'carton', 'ring', 'cube']

def portions(f):
    raw = (f.get('Portion') or {}).get('ref') or ''
    vals = ((f.get('Portion') or {}).get('value') or '').split()
    parts, tokens, i = raw.split(' '), [], 0
    while raw and i < len(parts):
        t = parts[i]
        if i + 1 < len(parts) and parts[i + 1].startswith('('):
            t += ' ' + parts[i + 1]; i += 1
        tokens.append(t); i += 1
    out = {}
    for t, v in zip(tokens, vals):
        try: out[t] = float(v)
        except ValueError: pass
    return out

def units_for(f):
    po = portions(f)
    got = {}
    for src, u in UNIT_OF:
        if u not in got and po.get(src):
            g = po[src]
            got[u] = round(g, 1) if g < 10 else round(g)
    return got

# ---------- Categories (for the dot colours / pattern finder only)
def cat_of(gid):
    top = gid.split('.')[0]
    if gid in ('5.8', '5.9', '5.10', '10.5') or top == '7': return 'sweet'
    if gid in ('10.6', '10.9.1', '10.9.2', '10.9.3', '10.9.4', '3.7', '4.2'): return 'dish'
    if gid == '10.11': return 'fat'
    return {'1': 'dairy', '2': 'egg', '3': 'meat', '4': 'fish', '5': 'grain', '6': 'veg', '8': 'fat', '9': 'drink',
            '12': 'nuts', '13': 'fruit', '14': 'nuts', '15': 'grain', '16': 'other', '10': 'other'}.get(top, 'other')

LIQUID_GROUPS = ('1.1', '9.1', '9.2', '9.3', '9.4', '9.5', '9.6')

# ---------- FODMAP rules (Monash University guidance). Returns (rating, reason)
def has(s, *words):
    return any(w in s for w in words)

ONION = ('hvitløk', 'rødløk', 'sjalottløk', 'gul løk', 'løk,', 'med løk', 'løk og', 'og løk', 'løksuppe', 'sprøstekt', 'purreløksuppe', 'forstekt løk', 'aioli', 'tzatziki', 'guacamole', 'salsa', 'hummus', 'falafel', 'arrabiata', 'løk ')
HIGH_FRUIT = ('eple', 'pære', 'mango', 'vannmelon', 'kirsebær', 'morell', 'plomme', 'fersken', 'nektarin', 'aprikos', 'fiken', 'daddel', 'svisk', 'bjørnebær', 'nashi')
CHECK_FRUIT = ('litchi', 'sharon', 'kaki', 'granateple', 'tamarind', 'kokebanan', 'jackfrukt', 'guava', 'cherimoya', 'physalis', 'rambutan', 'kaktusfiken',
               'pomelo', 'grapefrukt', 'honningmelon', 'galiamelon', 'kokos', 'avokado', 'rosin', 'gojibær', 'tranebær', 'nype', 'solbær', 'rips', 'stikkelsbær',
               'tyttebær', 'multe', 'molte', 'hyllebær', 'krekling', 'tindved', 'havtorn', 'aronia', 'rognebær', 'blokkebær', 'bærmiks', 'tørket')
LOW_FRUIT = ('blåbær', 'bringebær', 'jordbær', 'drue', 'ananas', 'appelsin', 'banan', 'klementin', 'kiwi', 'sitron', 'lime', 'pasjonsfrukt', 'papaya',
             'carambola', 'stjernefrukt', 'kumquat', 'kantaloupe', 'rabarbra')
HIGH_VEG = ('blomkål', 'artiskokk', 'artisjokk', 'sjampinjong', 'champignon', 'portobello', 'jordskokk')
CHECK_VEG = ('shiitake', 'rosenkål', 'søtpotet', 'mais', 'gresskar', 'fennikel', 'stangselleri', 'rødbete', 'sukkerert', 'erter', 'squash', 'zucchini', 'persillerot',
             'kantarell', 'steinsopp', 'traktkantarell', 'pepperrot', 'wasabi', 'brokkolispirer', 'solsikkespirer', 'linsespirer', 'chayote', 'lotus',
             'skorsonnerot', 'svartrot', 'brennesle', 'portulakk', 'wokblanding', 'avokado', 'spisskål', 'okra', 'aubergine')
LOW_VEG = ('agurk', 'brokkoli', 'grønnkål', 'gulrot', 'hodekål', 'rødkål', 'kinakål', 'pak-choi', 'bok choy', 'kålrot', 'nepe', 'pastinakk', 'sellerirot',
           'reddik', 'knutekål', 'mangold', 'spinat', 'salat', 'ruccola', 'endive', 'radicchio', 'sikori', 'tomat', 'paprika', 'ingefær', 'chili',
           'jalapeño', 'vannkastanje', 'bambusskudd', 'bønnespirer', 'mungbønnespirer', 'alfalfa', 'østerssopp', 'kassava', 'yams', 'brønnkarse',
           'gressløk', 'oliven', 'kapers', 'nori', 'potet', 'rabarbra')

def rate(name, gid):
    s = name.lower()
    top = gid.split('.')[0]
    lf = 'laktosefri' in s
    gf = 'glutenfri' in s

    # --- Clear high triggers, any group
    if has(s, 'sukkerfri', 'uten sukker', 'kunstig søtet') and has(s, 'pastill', 'tyggegummi', 'sjokolade', 'godteri'):
        return 'high', 'polyol'
    if has(s, 'vårløk'):
        return 'check', 'spring_onion'
    if has(s, 'purre') and gid.startswith('6'):
        return 'check', 'leek'
    if has(s, *ONION) and 'gressløk' not in s:
        return 'high', 'onion'
    if has(s, 'honning', 'agave', 'honni'):
        return 'high', 'fructose'

    # --- Herbs and spices
    if gid == '16':
        if 'hvitløk' in s: return 'high', 'onion'
        if has(s, 'karri', 'tacokrydder', 'chilipulver'): return 'check', 'blend'
        return 'low', None

    # --- Dairy
    if top == '1':
        if lf: return 'low', None
        if gid == '1.1':
            if has(s, 'laktoseredusert', 'kefir', 'kaffemelk'): return 'check', 'lactose_small'
            return 'high', 'lactose'
        if gid == '1.2':
            if has(s, 'skyr', 'gresk'): return 'check', 'lactose_small'
            return 'high', 'lactose'
        if gid == '1.3': return 'check', 'lactose_small'
        if gid == '1.4.5': return 'high', 'lactose_brunost'
        if 'gomme' in s: return 'high', 'lactose'
        if gid in ('1.4.6', '1.4.9') or has(s, 'ricotta', 'burrata', 'paneer'):
            if has(s, 'urter', 'krydder', 'pepper', 'bacon', 'tomat', 'dill', 'kantarell'): return 'check', 'label'
            return 'check', 'lactose_small'
        return 'low', None  # hard, aged and mould cheeses: almost no lactose

    # --- Eggs
    if gid == '2': return 'low', None

    # --- Meat, fish, shellfish
    if top in ('3', '4'):
        if gid in ('3.7', '4.2'):
            if has(s, 'sashimi') or (has(s, 'nigiri') and not has(s, 'tempura')): return 'low', None
            if has(s, 'maki') and has(s, 'laks', 'kveite', 'tunfisk', 'scampi'): return 'low', None
            if has(s, 'mango', 'bønne', 'chili con carne', 'lasagne', 'moussaka', 'bolognese', 'stroganoff', 'gulasj', 'kebab', 'pita', 'durum', 'hyrdepai'):
                return 'high', 'dish_high'
            return 'check', 'dish'
        if has(s, 'panert', 'innbakt', 'forfritert', 'nuggets', 'snitzel', 'schnitzel', 'panetter', 'fylt'): return 'check', 'wheat'
        if gid in ('3.5', '4.4', '3.8'):
            if gid == '3.8' and has(s, 'kjøttdeig', 'karbonadedeig') : return 'low', None
            if has(s, 'fenalår', 'spekeskinke', 'serrano', 'schwarzwald', 'bayonne', 'westfaler', 'kalkunfilet, naturell', 'ansjos', 'i vann', 'i olje', 'i gele', 'reinsdyr, kjøtt'):
                return 'low', None
            if has(s, 'makrell i tomat', 'brisling, i tomat'): return 'check', 'label'
            return 'check', 'processed'
        if has(s, 'crabsticks', 'surimi', 'krabbepinne'): return 'check', 'processed'
        return 'low', None  # plain meat, poultry, game, offal, fish, shellfish

    # --- Grains, bread, baking
    if top == '5':
        if gid == '5.1':
            if has(s, 'kikertmel', 'soyamel'): return 'high', 'gos'
            if gf or has(s, 'havremel', 'havrekli', 'maismel', 'rismel', 'bokhvete', 'maisstivelse', 'potetmel', 'teff', 'quinoa'): return 'low', None
            if has(s, 'mandelmel', 'kokosmel'): return 'check', 'portion'
            return 'check', 'wheat'
        if gid == '5.2':
            if has(s, 'ravioli', 'tortellini'): return 'check', 'dish'
            if gf or has(s, 'ris', 'hirse', 'bokhvete', 'quinoa', 'sorghum', 'glassnudler', 'havregryn', 'risnudler'): return 'low', None
            if has(s, 'amaranth'): return 'check', 'portion'
            return 'check', 'wheat'
        if gid == '5.3':
            if has(s, 'puffet ris') or (gf and has(s, 'corn flakes', 'mais- og risflak')): return 'low', None
            if has(s, 'all-bran', 'hvetekli'): return 'high', 'wheat_bran'
            if has(s, 'frukt', 'bær', 'müsli', 'granola', 'crüsli'): return 'check', 'muesli'
            return 'check', 'wheat' if has(s, 'hvete', 'weetabix') else 'label'
        if gid == '5.12':
            if has(s, 'havregrøt, med vann', 'havregrøt, uten salt, med vann', 'glutenfri'): return 'low', None
            return 'check', 'mixed'
        if gid in ('5.5.1', '5.5.2', '5.5.3', '5.6.1', '5.6.2', '5.6.3', '5.6.4', '5.6.5', '5.7'):
            if gf or has(s, 'riskaker', 'maislefse', 'tacoskjell'): return 'low', None
            return 'check', 'wheat'
        # Cookies, pancakes, cakes
        if has(s, 'eple', 'plomme', 'tørket frukt', 'pære') or ('rosin' in s and 'uten rosin' not in s): return 'high', 'fructose'
        if has(s, 'marengs'): return 'low', None
        if has(s, 'kransekake', 'marsipan', 'makron'): return 'check', 'portion'
        return 'check', 'baked'

    # --- Vegetables and vegetable products
    if top == '6':
        asp = 'asparges' in s and 'aspargesbønner' not in s
        if gid == '6.6':
            if asp or (has(s, 'grønnsaksblanding') and has(s, 'blomkål')): return 'high', 'polyol'
            if has(s, 'tomatpuré', 'babymais'): return 'low', None
            if has(s, 'blomkål', 'erter', 'rosenkål', 'sukkererter', 'lapskaus', 'puré', 'kremet', 'wokblanding', 'mais', 'surkål', 'syltede', 'soltørke',
                   'artisjokk', 'agurksalat', 'kålrotstappe', 'wakame', 'rødkål', 'ketchup', 'syltet', 'sjampinjong'):
                return 'check', 'label'
            if has(s, 'tomat', 'bambus', 'kapers', 'vannkastanje', 'nori', 'oliven', 'babymais'): return 'low', None
            return 'check', 'label'
        if asp: return 'high', 'fructan'
        if has(s, *HIGH_VEG): return 'high', 'polyol' if has(s, 'blomkål', 'sjampinjong', 'champignon', 'portobello', 'shiitake') else 'fructan'
        if has(s, *CHECK_VEG): return 'check', 'portion'
        if has(s, *LOW_VEG): return 'low', None
        return 'check', 'unknown'

    # --- Sugar, sweets, desserts
    if top == '7':
        if gid == '7.1': return 'low', None
        if gid == '7.2':
            if has(s, 'mørk', 'kokesjokolade, mørk', 'drops', 'skumgodt', 'marshmallow', 'tyggegummi'): return 'low', None
            if has(s, 'lakris'): return 'check', 'wheat'
            if has(s, 'marsipan'): return 'check', 'portion'
            return 'check', 'sweets'
        if gid == '7.3':
            if has(s, 'mango', 'eple'): return 'high', 'fructose'
            if (s.startswith('iskrem') or ' iskrem' in s) and not lf: return 'high', 'lactose'
            if has(s, 'gelé, av pulver', 'smørkrem', 'rabarbra'): return 'low', None
            return 'check', 'dessert'
        return 'check', 'label'

    # --- Fats, oils, dressings
    if top == '8':
        if gid in ('8.1', '8.2', '8.5'): return 'low', None
        if has(s, 'majones, ekte', 'majones, lett', 'majones, ekstra lett'): return 'low', None
        if has(s, 'cæsar', 'aioli'): return 'high', 'onion'
        if has(s, 'waldorf'): return 'high', 'fructose'
        return 'check', 'label'

    # --- Drinks
    if top == '9':
        if gid == '9.1':
            if lf: return 'low', None
            if has(s, 'te, svart', 'te, grønn', 'kaffe, traktet', 'kaffe, pulver', 'espresso', 'americano'): return 'low', None
            if has(s, 'havrebasert', 'soyabasert'): return 'check', 'plant_drink'
            if has(s, 'iste'): return 'check', 'label'
            return 'check', 'lactose_small'
        if gid == '9.2':
            if has(s, 'tomatjuice', 'gulrotjuice', 'grønn juice'): return 'check', 'portion'
            if has(s, 'eple', 'pære', 'sviske', 'mango', 'vannmelon', 'guava'): return 'high', 'fructose'
            if has(s, 'sitronsaft'): return 'low', None
            return 'check', 'juice'
        if gid == '9.3':
            if has(s, 'cider'): return 'high', 'fructose'
            if has(s, 'brennevin') or (has(s, 'rødvin', 'hvitvin, tørr') and not has(s, 'søt')) or has(s, 'pils', 'lettøl', 'gulløl', 'øl, alkoholfritt', 'lavkarbo'):
                return 'low', None
            return 'check', 'alcohol'
        if gid == '9.4':
            if has(s, 'fruktjuice'): return 'check', 'juice'
            return 'low', None
        if gid == '9.5':
            if 'havre' in s: return 'check', 'plant_drink'
            if has(s, 'mandelbasert', 'risbasert'): return 'low', None
            return 'check', 'plant_drink'
        return 'low', None

    # --- Legumes
    if gid == '12':
        if has(s, 'aspargesbønner'): return 'low', None
        if has(s, 'sukkererter', 'erter, fryst', 'erter, grønne', 'edamame', 'meterbønner'): return 'check', 'portion'
        if has(s, 'hermetisk') and has(s, 'kikerter', 'linser', 'smørbønner'): return 'check', 'gos_canned'
        return 'high', 'gos'

    # --- Fruit and berries
    if top == '13':
        if has(s, 'smoothie'): return 'check', 'juice'
        if has(s, 'syltetøy', 'marmelade', 'kompott'):
            if has(s, 'uten tilsatt sukker', 'lett'): return 'check', 'label'
            if has(s, *HIGH_FRUIT): return 'high', 'fructose'
            if has(s, 'jordbær', 'bringebær', 'blåbær', 'appelsinmarmelade'): return 'low', None
            return 'check', 'portion'
        if has(s, 'eplemos'): return 'high', 'fructose'
        if has(s, 'granateple', 'paradisepler', 'kaktusfiken'): return 'check', 'portion'
        if has(s, 'daddelkuler'): return 'high', 'fructose'
        if has(s, *HIGH_FRUIT): return 'high', 'fructose'
        if has(s, 'hermetisk', 'cocktail', 'sukkerlake', 'egen saft'): return 'check', 'portion'
        if has(s, 'kokosmasse', 'banan, tørket'): return 'check', 'portion'
        if has(s, 'sitronskall', 'appelsinskall'): return 'low', None
        if has(s, *CHECK_FRUIT): return 'check', 'portion'
        if has(s, *LOW_FRUIT): return 'low', None
        return 'check', 'unknown'

    # --- Nuts and seeds
    if top == '14':
        if has(s, 'cashew', 'pistasj'): return 'high', 'gos'
        if has(s, 'nøtteblanding', 'chilinøtter'): return 'check', 'label'
        if has(s, 'mandel', 'mandl', 'hasselnøtt', 'solsikke', 'linfrø', 'psyllium'): return 'check', 'portion'
        return 'low', None

    # --- Potatoes
    if top == '15':
        if has(s, 'potetsalat', 'fløtegratinerte', 'potetmos, potetstappe', 'potetmospulver, med melk'): return 'check', 'mixed'
        return 'low', None

    # --- Mixed group 10
    if gid == '10.5':
        if has(s, 'potetchips', 'tortillachips', 'popcorn'): return 'low', None
        if has(s, 'linse'): return 'check', 'gos_canned'
        if has(s, 'saltstenger'): return 'check', 'wheat'
        return 'check', 'label'
    if gid == '10.6':
        if has(s, 'tofu, silke'): return 'high', 'gos'
        if s.startswith('tofu') or has(s, 'tempeh', 'tahini'): return 'low', None
        if has(s, 'bønne', 'kikert', 'linse'): return 'high', 'gos'
        if has(s, 'soppstuing'): return 'high', 'polyol'
        if has(s, 'sushi') and has(s, 'tofu', 'mango'): return 'low' if 'tofu' in s else 'high', None if 'tofu' in s else 'fructose'
        return 'check', 'label'
    if gid == '10.7':
        if has(s, 'kondensert melk'): return 'high', 'lactose'
        if has(s, 'butterdeig', 'wonton', 'filodeig'): return 'check', 'wheat'
        if has(s, 'karripasta', 'urtesalt', 'sanasol', 'sjokoladepulver'): return 'check', 'label'
        if has(s, 'kokosmelk'): return 'check', 'portion'
        return 'low', None
    if gid == '10.11':
        if has(s, 'soyasaus', 'worcester'): return 'low', None
        if has(s, 'balsamico', 'miso'): return 'check', 'portion'
        return 'check', 'label'
    if gid.startswith('10.9'):
        if has(s, 'blomkål', 'asparges', 'jordskokk', 'sopp', 'linse', 'minestrone', 'pære'): return 'high', 'dish_high'
        return 'check', 'dish'
    return 'check', 'unknown'

REASON_TAGS = {
    'onion': ['garlic_onion'], 'spring_onion': ['garlic_onion'], 'leek': ['garlic_onion'], 'dish_high': ['garlic_onion'],
    'lactose': ['lactose'], 'lactose_small': ['lactose'], 'lactose_brunost': ['lactose'], 'fructose': ['fructose'], 'juice': ['fructose'],
    'polyol': ['polyol'], 'fructan': ['wheat'], 'wheat': ['wheat'], 'wheat_bran': ['wheat'], 'gos': ['gos'], 'gos_canned': ['gos'],
}

WHY = {
    'onion': ('Onion or garlic: lots of fructans.', 'Løk eller hvitløk: mye fruktaner.'),
    'spring_onion': ('Spring onion: the green part is fine, the white part has a lot of fructans.', 'Vårløk: det grønne går fint, det hvite har mye fruktaner.'),
    'leek': ('Leek: the green leaves are fine, the white part has a lot of fructans.', 'Purre: de grønne bladene går fint, det hvite har mye fruktaner.'),
    'dish_high': ('Usually made with onion, garlic, beans or wheat.', 'Lages som regel med løk, hvitløk, bønner eller hvete.'),
    'dish': ('A mixed dish: depends on what is in it (often onion, garlic or wheat).', 'En blandet rett: kommer an på hva som er i (ofte løk, hvitløk eller hvete).'),
    'lactose': ('Has lactose. Lactose-free versions are fine.', 'Har laktose. Laktosefrie varianter går fint.'),
    'lactose_small': ('Some lactose. Small amounts are usually fine.', 'Litt laktose. Små mengder går som regel fint.'),
    'lactose_brunost': ('Brunost is high in lactose. Lactose-free versions exist.', 'Brunost har mye laktose. Det finnes laktosefri brunost.'),
    'fructose': ('Excess fruit sugar (fructose) or sorbitol.', 'Mye fruktsukker (fruktose) eller sorbitol.'),
    'polyol': ('Polyols (sugar alcohols like mannitol or sorbitol).', 'Polyoler (sukkeralkoholer som mannitol eller sorbitol).'),
    'fructan': ('Lots of fructans.', 'Mye fruktaner.'),
    'wheat': ('Wheat, rye or barley: a small portion is often fine, more has a lot of fructans.', 'Hvete, rug eller bygg: en liten porsjon går ofte fint, mer gir mye fruktaner.'),
    'wheat_bran': ('Wheat bran: lots of fructans.', 'Hvetekli: mye fruktaner.'),
    'gos': ('Beans, lentils and some nuts have GOS and fructans.', 'Bønner, linser og noen nøtter har GOS og fruktaner.'),
    'gos_canned': ('Canned and rinsed: a small portion (about ½ dl) is low FODMAP.', 'Hermetisk og skylt: en liten porsjon (ca. ½ dl) er lav-FODMAP.'),
    'portion': ('Low FODMAP in a small portion, more can be too much.', 'Lav-FODMAP i en liten porsjon, mer kan bli for mye.'),
    'juice': ('Juice and smoothies pack a lot of fruit sugar: a small glass is easier.', 'Juice og smoothie har mye fruktsukker: et lite glass er lettere.'),
    'processed': ('Processed meat or fish: check the label for onion, garlic or wheat.', 'Bearbeidet kjøtt eller fisk: sjekk etiketten for løk, hvitløk eller hvete.'),
    'baked': ('Baked with wheat flour and often milk: a small piece is often fine.', 'Bakt med hvetemel og ofte melk: et lite stykke går ofte fint.'),
    'dessert': ('Often has milk (lactose) or fruit: small portions are easier.', 'Har ofte melk (laktose) eller frukt: små porsjoner er lettere.'),
    'mixed': ('Depends on what is in it: milk, wheat or toppings.', 'Kommer an på hva som er i: melk, hvete eller tilbehør.'),
    'plant_drink': ('A small glass (about 125 ml) is usually fine.', 'Et lite glass (ca. 1,25 dl) går som regel fint.'),
    'blend': ('Spice blends can have onion or garlic powder. Check the label.', 'Krydderblandinger kan ha løk- eller hvitløkspulver. Sjekk etiketten.'),
    'alcohol': ('Sweet wine, liqueur and dark beer vary. Dry wine, lager and spirits are lower.', 'Søt vin, likør og mørkt øl varierer. Tørr vin, pils og brennevin er lavere.'),
    'muesli': ('Often has dried fruit, honey or wheat.', 'Har ofte tørket frukt, honning eller hvete.'),
    'sweets': ('Often has milk, wheat or sweeteners. Small amounts are usually fine.', 'Har ofte melk, hvete eller søtstoff. Små mengder går som regel fint.'),
    'label': ('Depends on the product. Check the label for onion, garlic, wheat, honey or sweeteners.', 'Kommer an på produktet. Sjekk etiketten for løk, hvitløk, hvete, honning eller søtstoff.'),
    'unknown': ('Not tested for FODMAP. Go by the ingredients and how your stomach feels.', 'Ikke testet for FODMAP. Gå etter ingrediensene og hvordan magen reagerer.'),
}

def main():
    nb = json.load(open(os.path.join(DATA, 'foodcase-food-nb.json')))['foods']
    en = {f['id']: f for f in json.load(open(os.path.join(DATA, 'foodcase-food-en.json')))['foods']}
    # Skip ids the curated base already covers.
    src = open(os.path.join(ROOT, 'tools', 'foodbase.py')).read()
    used = set(re.findall(r"'(\d{2}\.\d{3})'", src))

    def num(f, k):
        try: return round(float((f.get(k) or {}).get('value')), 1)
        except (TypeError, ValueError): return 0.0

    rows, counts = [], {}
    for f in nb:
        if f['groupId'] in SKIP_GROUPS or f['id'] in used:
            continue
        gid = f['groupId']
        name = f['name'].strip()
        ename = (en.get(f['id']) or {}).get('name', '').strip() or name
        kcal = round(num(f, 'Energi2'))
        fod, why = rate(name, gid)
        counts[fod] = counts.get(fod, 0) + 1
        units = units_for(f)
        liquid = gid in LIQUID_GROUPS
        d = next(([1, u] for u in DEFAULT_ORDER if u in units), None)
        if not d:
            d = [5, 'g'] if gid in ('16', '10.7') else [100, 'ml' if liquid else 'g']
        syn = (f.get('synonym') or '').strip()
        row = [f['id'], name, ename, cat_of(gid), fod, why or 0,
               [kcal, num(f, 'Protein'), num(f, 'Fett'), num(f, 'Karbo')],
               [[u, g] for u, g in units.items()], d, 1 if liquid else 0]
        if syn and syn.lower() not in name.lower():
            row.append(syn)
        rows.append(row)

    rows.sort(key=lambda r: r[1])
    out = [
        '// GENERATED by tools/foodtable.py from Matvaretabellen 2026 (Mattilsynet, matvaretabellen.no, NLOD licence). Do not edit by hand.',
        '// Every food there that the curated base (foodbase.js) does not already have. Nutrition and portions are Matvaretabellen\'s;',
        '// FODMAP dots follow Monash University guidance: low / check (depends on portion, recipe or product) / high.',
        '// Row: [mvtId, nb name, en name, cat, fodmap, why (key in WHY or 0), [kcal, protein, fat, carbs per 100 g], [[unit, grams]], default [amount, unit], liquid, synonym?]',
        '',
        'export const TABLE = [',
    ]
    out += ['  ' + json.dumps(r, ensure_ascii=False, separators=(',', ':')) + ',' for r in rows]
    out.append('];')
    out.append('')
    out.append('export const WHY = {')
    out += [f"  {k}: {{ en: {json.dumps(v[0], ensure_ascii=False)}, nb: {json.dumps(v[1], ensure_ascii=False)} }}," for k, v in WHY.items()]
    out.append('};')
    out.append('export const WHY_TAGS = ' + json.dumps(REASON_TAGS) + ';')
    used_why = {r[5] for r in rows if r[5]}
    missing = used_why - set(WHY)
    if missing: raise SystemExit(f'missing WHY texts: {missing}')
    open(OUT, 'w').write('\n'.join(out) + '\n')
    print('wrote', OUT, len(rows), 'foods', counts, f'{os.path.getsize(OUT) // 1024} KB')

main()
