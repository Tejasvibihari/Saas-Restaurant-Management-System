import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/* -------------------------------------------------------------------
   Local dish image library (server/public/food) + fuzzy dish matching.

   Matching pipeline for a dish name:
     1. normalize  -> lowercase, strip accents/punctuation, merge compounds
     2. canonical  -> transliteration + synonym map (panir -> paneer,
                      biriyani -> biryani, chowmein -> noodle, ...)
     3. stem       -> plural / suffix folding (rolls -> roll, momos -> momo)
     4. weigh      -> filler & size words dropped, descriptors down-weighted,
                      dish-type nouns ("heads") up-weighted
     5. score      -> weighted, typo-tolerant overlap in both directions,
                      with guards so "Egg Roll" never matches "Egg Biryani"
-------------------------------------------------------------------- */

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const IMAGE_EXT_RE = /\.(webp|png|jpe?g|gif|avif|svg)$/i
const CANDIDATE_FOOD_DIRS = [
    process.env.FOOD_IMAGES_DIR ? path.resolve(process.env.FOOD_IMAGES_DIR) : null,
    path.resolve(__dirname, '../../public/food'),
    path.resolve(__dirname, '../../food'),
    path.resolve(__dirname, '../../../admin/public/food'),
].filter(Boolean)

function resolveFoodDir() {
    for (const dir of CANDIDATE_FOOD_DIRS) {
        try {
            if (fs.existsSync(dir) && fs.readdirSync(dir).some((f) => IMAGE_EXT_RE.test(f))) {
                return dir
            }
        } catch {
            // Try next candidate
        }
    }
    return CANDIDATE_FOOD_DIRS[0]
}

export const ADMIN_FOOD_DIR = resolveFoodDir()

/** Score at/above which a local image is a confident match (no web search needed). */
export const LOCAL_STRONG_SCORE = 0.6
/** Score at/above which a local image is shown as a "related" suggestion. */
export const LOCAL_RELATED_SCORE = 0.45

/* ----------------------------- Vocabulary ----------------------------- */

// Words that carry no information about what the dish looks like.
const FILLER_WORDS = new Set([
    'a', 'an', 'the', 'with', 'and', 'n', 'of', 'in', 'on', 'for', 'or', 'by', 'from',
    'special', 'spl', 'spcl', 'classic', 'homemade', 'home', 'made', 'style', 'fresh',
    'house', 'chef', 'chefs', 'signature', 'famous', 'delicious', 'tasty', 'yummy',
    'authentic', 'traditional', 'premium', 'deluxe', 'super', 'best', 'new', 'our',
    'extra', 'regular', 'reg', 'large', 'small', 'medium', 'med', 'mini', 'jumbo',
    'big', 'king', 'size', 'half', 'full', 'quarter', 'qtr', 'plate', 'plates',
    'bowl', 'glass', 'cup', 'bottle', 'portion', 'serve', 'serves', 'pc', 'pcs',
    'piece', 'pieces', 'nos', 'no', 'ml', 'ltr', 'litre', 'liter', 'l', 'gm', 'gms',
    'g', 'kg', 'inch', 'inches', 'rs', 'inr', 'only', 'each', 'per',
    'jpg', 'jpeg', 'png', 'webp',
])

// Descriptors that shape the dish a little but should never decide a match.
const LOW_WEIGHT_WORDS = new Set([
    'masala', 'spicy', 'hot', 'crispy', 'crunchy', 'dry', 'gravy', 'plain', 'simple',
    'normal', 'desi', 'chatpata', 'tadka', 'tawa', 'stuffed', 'loaded', 'creamy',
    'royal', 'shahi', 'mughlai', 'punjabi', 'amritsari', 'lucknowi', 'hyderabadi',
    'kolkata', 'bombay', 'mumbai', 'delhi', 'nawabi', 'kashmiri', 'dhaba', 'restaurant',
    'cold', 'iced', 'chilled', 'sweet', 'salted', 'sada',
])

// Ingredients / proteins: important, but a shared ingredient alone is not a match.
const INGREDIENT_WORDS = new Set([
    'veg', 'nonveg', 'egg', 'chicken', 'mutton', 'lamb', 'goat', 'fish', 'prawn',
    'shrimp', 'keema', 'paneer', 'cheese', 'corn', 'aloo', 'mushroom', 'soya',
    'gobi', 'chana', 'rajma', 'palak', 'matar', 'bhindi', 'butter', 'garlic',
    'onion', 'capsicum', 'tomato', 'kaju', 'malai', 'mix', 'chocolate', 'vanilla',
    'strawberry', 'mango', 'honey', 'chilli', 'schezwan', 'tandoori', 'afghani',
    'peri', 'fried', 'steamed', 'kurkure', 'jeera', 'mint', 'lemon', 'achari',
    'tikka', 'manchurian', 'kadai', 'peas', 'dahi', 'cream', 'nutella', 'oreo',
    'pineapple', 'banana', 'coconut', 'pepper', 'pepperoni', 'sausage',
    'makhani', 'lababdar', 'saag', 'methi',
])

// Proteins / bases: two different ones on each side is a visible mismatch.
const PROTEIN_WORDS = new Set([
    'veg', 'egg', 'chicken', 'mutton', 'lamb', 'fish', 'prawn', 'keema', 'paneer',
    'mushroom', 'soya', 'aloo', 'gobi', 'chana', 'rajma',
])

// Dish types: what the photo actually shows.
const HEAD_WORDS = new Set([
    'biryani', 'pulao', 'rice', 'pizza', 'burger', 'sandwich', 'momo', 'roll',
    'noodle', 'pasta', 'naan', 'roti', 'paratha', 'kulcha', 'bhatura', 'dosa',
    'idli', 'vada', 'uttapam', 'upma', 'curry', 'dal', 'soup', 'salad', 'fries',
    'fry', 'kebab', 'lollipop', 'chaap', 'coffee', 'tea', 'lassi', 'shake', 'juice',
    'drink', 'water', 'mojito', 'cake', 'pastry', 'brownie', 'donut', 'waffle',
    'icecream', 'kulfi', 'halwa', 'jamun', 'rasgulla', 'rasmalai', 'kheer', 'rabri',
    'falooda', 'jalebi', 'samosa', 'kachori', 'pakora', 'chaat', 'puri', 'bhaji',
    'pav', 'dhokla', 'kofta', 'raita', 'thali', 'bread', 'tikki', 'bhel', 'chole',
    'changezi', 'korma', 'kadhi', 'khichdi', 'sizzler', 'wings',
    'nuggets', 'popcorn', 'omelette', 'bhurji', 'sundae', 'mocktail', 'chai',
    'dumpling', 'taco', 'nachos', 'quesadilla', 'garlicbread', 'manchurian',
    'dopyaza', 'tikka',
])

// Sweets: a savoury dish never takes a dessert photo ("Moong Dal" vs "Moong Dal Halwa"), or the reverse.
const DESSERT_HEADS = new Set([
    'cake', 'pastry', 'brownie', 'donut', 'waffle', 'icecream', 'kulfi', 'halwa', 'jamun',
    'rasgulla', 'rasmalai', 'kheer', 'rabri', 'falooda', 'jalebi', 'sundae',
])

// Heads that are different dishes but look close enough to stand in.
const RELATED_HEADS = [
    ['rice', 'pulao'],
    ['biryani', 'pulao'],
    ['tea', 'chai'],
    ['curry', 'korma'],
    ['curry', 'makhani'],
    ['curry', 'kofta'],
    ['roti', 'naan'],
    ['roti', 'paratha'],
    ['naan', 'kulcha'],
    ['shake', 'lassi'],
    ['pastry', 'cake'],
    ['brownie', 'cake'],
    ['kebab', 'tikka'],
    ['fries', 'fry'],
]
const RELATED_HEAD_SET = new Set(
    RELATED_HEADS.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]),
)

// Transliterations, misspellings and synonyms -> canonical token(s).
const CANONICAL = {
    // paneer & dairy
    panir: 'paneer', paner: 'paneer', pneer: 'paneer', panner: 'paneer', paneeer: 'paneer',
    chees: 'cheese', chese: 'cheese',
    // rice dishes
    biriyani: 'biryani', briyani: 'biryani', biriani: 'biryani', biryanii: 'biryani',
    biryaani: 'biryani', briyni: 'biryani', biryni: 'biryani',
    pulav: 'pulao', pulaw: 'pulao', pilaf: 'pulao', pilau: 'pulao', pulau: 'pulao',
    chawal: 'rice', chaawal: 'rice', bhaat: 'rice',
    khichri: 'khichdi', khichadi: 'khichdi',
    // breads
    nan: 'naan', parantha: 'paratha', prantha: 'paratha', paratha: 'paratha',
    parotta: 'paratha', porotta: 'paratha', lachha: 'laccha', lacha: 'laccha',
    chapati: 'roti', chapatti: 'roti', chapathi: 'roti', phulka: 'roti', fulka: 'roti',
    rumaali: 'rumali', bhature: 'bhatura', bhatoora: 'bhatura',
    kulche: 'kulcha', pao: 'pav', pau: 'pav', paav: 'pav',
    // curries & veg
    makhni: 'makhani', makhanwala: 'makhani', makkhani: 'makhani',
    daal: 'dal', dhal: 'dal', dhaal: 'dal', dall: 'dal',
    chhole: 'chole', chola: 'chole', cholle: 'chole', chhola: 'chole', chholey: 'chole', choley: 'chole',
    channa: 'chana', chhana: 'chana', chane: 'chana',
    alu: 'aloo', allo: 'aloo', aaloo: 'aloo', potato: 'aloo', potatoes: 'aloo',
    gobhi: 'gobi', gobhee: 'gobi', cauliflower: 'gobi',
    mattar: 'matar', mutter: 'matar', mutar: 'matar', muttor: 'matar', muttar: 'matar', mator: 'matar', mattor: 'matar', peas: 'matar',
    paalak: 'palak', spinach: 'palak', bhendi: 'bhindi', okra: 'bhindi',
    jira: 'jeera', zeera: 'jeera',
    pyaza: 'dopyaza', pyaaza: 'dopyaza', piyaza: 'dopyaza', pyaz: 'dopyaza',
    dopiaza: 'dopyaza', dopyaaza: 'dopyaza', dupiaza: 'dopyaza',
    kadhai: 'kadai', karahi: 'kadai', karai: 'kadai', kadhaai: 'kadai', kaadhi: 'kadai', kadahi: 'kadai',
    tika: 'tikka', tikkah: 'tikka',
    kofte: 'kofta', koftay: 'kofta',
    kurma: 'korma', khurma: 'korma', khorma: 'korma', qorma: 'korma',
    jhalfreji: 'jalfrezi', jalfreji: 'jalfrezi', jhalfrezi: 'jalfrezi', jalfarezi: 'jalfrezi', jalfrazi: 'jalfrezi',
    lajwab: 'lajawab', panchratna: 'panchratan', kolapuri: 'kolhapuri',
    moong: 'mung', makai: 'corn', makki: 'corn', bundi: 'boondi', bhujiya: 'bhujia',
    adrak: 'adraki', haryali: 'hariyali', stuff: 'stuffed', papadum: 'papad',
    munchow: 'manchow', munchaw: 'manchow', manchaow: 'manchow',
    mashroom: 'mushroom', mushrom: 'mushroom', mashrum: 'mushroom',
    capsicums: 'capsicum', shimla: 'capsicum',
    // kebabs & starters
    kabab: 'kebab', kabob: 'kebab', kebap: 'kebab', kababs: 'kebab',
    sheek: 'seekh', sheekh: 'seekh', seek: 'seekh', sikh: 'seekh',
    barbeque: 'bbq', barbecue: 'bbq', barbaque: 'bbq', barbique: 'bbq',
    lolipop: 'lollipop', lollypop: 'lollipop', lolypop: 'lollipop',
    pakoda: 'pakora', pakode: 'pakora', pakore: 'pakora', pakodi: 'pakora', bhajiya: 'pakora',
    bhajji: 'bhaji', tikkie: 'tikki', tikiya: 'tikki',
    samosas: 'samosa', kachauri: 'kachori', kachodi: 'kachori',
    tandoor: 'tandoori', tandori: 'tandoori',
    manchuri: 'manchurian', manchoorian: 'manchurian', manchurain: 'manchurian',
    chilly: 'chilli', chili: 'chilli', chille: 'chilli', chilley: 'chilli',
    schezuan: 'schezwan', szechuan: 'schezwan', sichuan: 'schezwan', shezwan: 'schezwan',
    schezwaan: 'schezwan', sezwan: 'schezwan', szechwan: 'schezwan',
    // Indo-Chinese & fast food
    chowmein: 'noodle', chowmin: 'noodle', chaumin: 'noodle', chaumine: 'noodle',
    chawmin: 'noodle', chawmein: 'noodle', chowmeen: 'noodle', hakka: 'noodle', maggi: 'noodle',
    noodels: 'noodle', nodles: 'noodle',
    spaghetti: 'pasta', macaroni: 'pasta', penne: 'pasta', fusilli: 'pasta', alfredo: 'pasta',
    momos: 'momo', dumpling: 'momo', dumplings: 'momo', dimsum: 'momo', dimsums: 'momo',
    frankie: 'roll', franky: 'roll', kathi: 'roll', kati: 'roll', wrap: 'roll',
    wraps: 'roll', shawarma: 'roll', shawarama: 'roll', rolls: 'roll',
    burgur: 'burger', burgar: 'burger', sandwhich: 'sandwich', sandwitch: 'sandwich',
    sandwic: 'sandwich', sanwich: 'sandwich', piza: 'pizza', pizzza: 'pizza',
    frenchfries: 'fries', chips: 'fries',
    garlicbread: 'garlicbread',
    // drinks
    chai: 'tea', chaay: 'tea', chay: 'tea', kadak: 'tea',
    milkshake: 'shake', shakes: 'shake', smoothie: 'shake', thickshake: 'shake',
    lasi: 'lassi', lassee: 'lassi', chaach: 'lassi', chaas: 'lassi', chhach: 'lassi', buttermilk: 'lassi',
    coke: 'drink', pepsi: 'drink', sprite: 'drink', fanta: 'drink', soda: 'drink',
    thumsup: 'drink', limca: 'drink', mirinda: 'drink', softdrink: 'drink',
    beverage: 'drink', beverages: 'drink', aerated: 'drink',
    frappe: 'coffee', cappuccino: 'coffee', capuccino: 'coffee', latte: 'coffee',
    espresso: 'coffee', americano: 'coffee', mocha: 'coffee', cofee: 'coffee', coffe: 'coffee',
    bisleri: 'water', mineral: 'water',
    // desserts
    halva: 'halwa', jaamun: 'jamun', gulaab: 'gulab', gulabjamun: 'gulab jamun',
    rasagulla: 'rasgulla', rosogolla: 'rasgulla', rasogolla: 'rasgulla', rasgula: 'rasgulla',
    rossogolla: 'rasgulla', rasmalaai: 'rasmalai', rabdi: 'rabri', rabadi: 'rabri',
    khir: 'kheer', payasam: 'kheer', jilebi: 'jalebi', jalabi: 'jalebi', imarti: 'jalebi',
    faluda: 'falooda', doughnut: 'donut', doughnuts: 'donut', donuts: 'donut',
    icecream: 'icecream', gelato: 'icecream', scoop: 'icecream',
    // street food
    golgappa: 'pani puri', golgappe: 'pani puri',
    puchka: 'pani puri', phuchka: 'pani puri', panipuri: 'pani puri',
    papri: 'papdi', papadi: 'papdi', bhelpuri: 'bhel puri', sevpuri: 'sev puri',
    pavbhaji: 'pav bhaji', vadapav: 'vada pav', wada: 'vada', vadai: 'vada', vade: 'vada',
    idly: 'idli', idlis: 'idli', dosai: 'dosa', dose: 'dosa', uthappam: 'uttapam',
    uttappam: 'uttapam', utapam: 'uttapam', dhoklaa: 'dhokla',
    // proteins
    murgh: 'chicken', murg: 'chicken', chiken: 'chicken', chikken: 'chicken', chkn: 'chicken',
    gosht: 'mutton', ghosht: 'mutton', matan: 'mutton', goat: 'mutton', lamb: 'mutton',
    anda: 'egg', ande: 'egg', eggs: 'egg', machli: 'fish', machhli: 'fish', macchi: 'fish',
    jhinga: 'prawn', prawns: 'prawn', shrimp: 'prawn', shrimps: 'prawn',
    vegetable: 'veg', vegetables: 'veg', veggie: 'veg', veggies: 'veg', vegg: 'veg',
    mixed: 'mix', non: 'nonveg',
}

// Two-word phrases that should be treated as one token.
const COMPOUNDS = [
    [/\bice\s*cream\b/g, 'icecream'],
    [/\bdo\s*p[iy]+a+[zj]+a+\b/g, 'dopyaza'],
    [/\bmakh+an\s*wala\b/g, 'makhani'],
    [/\bbaby\s*corns?\b/g, 'baby corn'],
    [/\bgarlic\s*bread\b/g, 'garlicbread'],
    [/\bfrench\s*fr(?:ies|y)\b/g, 'fries'],
    [/\bsoft\s*drinks?\b/g, 'drink'],
    [/\bcold\s*drinks?\b/g, 'drink'],
    [/\bmilk\s*shakes?\b/g, 'shake'],
    [/\bnon[\s-]*veg(?:etarian)?\b/g, 'nonveg'],
    [/\bdim\s*sums?\b/g, 'momo'],
    [/\bbar\s*b\s*q(?:ue)?\b/g, 'bbq'],
    [/\bra+h?\s*ra+h?\b/g, 'rara'],
    [/\brogan\s*j(?:osh|osht|ush)\b/g, 'roganjosh'],
    // before the "pao" -> "pav" (bread) synonym applies
    [/\bkung\s*pa[ow]\b/g, 'kungpao'],
    [/\bkali\s*mir?ch[i]?\b/g, 'black pepper'],
    [/\bchow\s*m[ei]+n\b/g, 'noodle'],
    [/\bgol\s*gapp[ae]\b/g, 'pani puri'],
    [/\bmac\s*(?:and|n)\s*cheese\b/g, 'pasta cheese'],
]

/* ----------------------------- Normalization ----------------------------- */

export function normalizeFoodText(value) {
    let text = String(value ?? '')
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/['’`]/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    for (const [re, rep] of COMPOUNDS) text = text.replace(re, rep)
    return text
}

function stemToken(token) {
    if (CANONICAL[token]) return CANONICAL[token]
    if (HEAD_WORDS.has(token) || INGREDIENT_WORDS.has(token)) return token
    let t = token
    if (t.length > 5 && t.endsWith('ies')) t = `${t.slice(0, -3)}y`
    else if (t.length > 4 && /(?:ches|shes|sses|xes)$/.test(t)) t = t.slice(0, -2)
    else if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) t = t.slice(0, -1)
    return CANONICAL[t] ?? t
}

/**
 * Canonical, de-duplicated tokens of a dish/file name (filler removed).
 * Quantities such as "6 pcs", "500 ml" and stray prices are dropped; dish
 * numbers that are part of a name ("Chicken 65") are kept.
 */
export function canonicalFoodTokens(value) {
    const text = normalizeFoodText(value)
        // quantities like "6 pcs", "500ml", "2 x"
        .replace(/\b\d+\s*(?:pcs?|pieces?|nos?|ml|ltr|l|gm?s?|kg|inch(?:es)?|x)\b/g, ' ')
        .replace(/\bx\s*\d+\b/g, ' ')
    const out = []
    for (const raw of text.split(' ')) {
        if (!raw) continue
        if (/^\d+$/.test(raw) && (raw.length > 3 || raw.length < 2)) continue
        const mapped = stemToken(raw)
        for (const part of String(mapped).split(' ')) {
            const t = stemToken(part)
            if (!t || FILLER_WORDS.has(t)) continue
            if (!out.includes(t)) out.push(t)
        }
    }
    return out
}

function tokenWeight(token) {
    if (HEAD_WORDS.has(token)) return 2
    if (LOW_WEIGHT_WORDS.has(token)) return 0.35
    if (INGREDIENT_WORDS.has(token)) return 1
    return 1.2 // unknown, specific word (e.g. "lababdar", "changezi", "65")
}

function isHead(token) {
    return HEAD_WORDS.has(token)
}

function levenshtein(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
    for (let i = 1; i <= a.length; i++) {
        const cur = [i]
        let rowMin = i
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1
            cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
            if (cur[j] < rowMin) rowMin = cur[j]
        }
        if (rowMin > max) return max + 1
        prev = cur
    }
    return prev[b.length]
}

/** Similarity of two canonical tokens: 1 exact, ~0.85 typo/stem, 0.5 related dish, else 0. */
export function tokenSimilarity(a, b) {
    if (a === b) return 1
    if (RELATED_HEAD_SET.has(`${a}|${b}`)) return 0.5
    if (/^\d+$/.test(a) || /^\d+$/.test(b)) return 0
    const minLen = Math.min(a.length, b.length)
    if (minLen < 4) return 0
    if (minLen >= 5 && (a.startsWith(b) || b.startsWith(a))) return 0.85
    const maxEdits = minLen >= 7 ? 2 : 1
    if (levenshtein(a, b, maxEdits) <= maxEdits) return 0.85
    return 0
}

function bestSimilarity(token, others) {
    let best = 0
    for (const o of others) {
        const s = tokenSimilarity(token, o)
        if (s > best) best = s
        if (best === 1) break
    }
    return best
}

/**
 * Scores how well a candidate (image file name, web image title, ...) fits a
 * dish, 0..1. Both arguments are canonical token arrays.
 */
export function scoreTokenMatch(dishTokens, candidateTokens) {
    if (dishTokens.length === 0 || candidateTokens.length === 0) return 0

    const dishKey = [...dishTokens].sort().join(' ')
    const candKey = [...candidateTokens].sort().join(' ')
    if (dishKey === candKey) return 1

    // Same dish apart from descriptors: "Mushroom Matar" vs "Mushroom Matar Masala".
    const coreKey = (tokens) => tokens.filter((t) => !LOW_WEIGHT_WORDS.has(t)).sort()
    const dishCore = coreKey(dishTokens)
    const sameCore = dishCore.length >= 2 && dishCore.join(' ') === coreKey(candidateTokens).join(' ')

    let dishTotal = 0
    let dishMatched = 0
    let coreMatched = 0
    for (const t of dishTokens) {
        const w = tokenWeight(t)
        const s = bestSimilarity(t, candidateTokens)
        dishTotal += w
        dishMatched += w * s
        if (s >= 0.85 && !LOW_WEIGHT_WORDS.has(t) && !INGREDIENT_WORDS.has(t)) coreMatched++
    }

    let candTotal = 0
    let candMatched = 0
    for (const t of candidateTokens) {
        const w = tokenWeight(t)
        candTotal += w
        candMatched += w * bestSimilarity(t, dishTokens)
    }

    const recall = dishTotal ? dishMatched / dishTotal : 0
    const precision = candTotal ? candMatched / candTotal : 0
    let score = 0.65 * recall + 0.35 * precision

    // Dish-type guard: "Egg Roll" must not become "Egg Biryani".
    const dishHeads = dishTokens.filter(isHead)
    const candHeads = candidateTokens.filter(isHead)
    if (dishHeads.length > 0) {
        let headSim = 0
        for (const h of dishHeads) headSim = Math.max(headSim, bestSimilarity(h, candHeads))
        if (candHeads.length > 0 && headSim === 0) score *= 0.2
        else if (candHeads.length === 0) score *= 0.6
        else if (headSim < 0.85) score *= 0.85
        if (
            candHeads.length > 0 &&
            dishHeads.some((h) => DESSERT_HEADS.has(h)) !== candHeads.some((h) => DESSERT_HEADS.has(h))
        ) {
            score *= 0.5
        }
    } else if (coreMatched === 0) {
        // Only ingredients/descriptors in common (e.g. "Chicken 65" vs "Chicken Curry").
        const dishHasSpecific = dishTokens.some(
            (t) => !LOW_WEIGHT_WORDS.has(t) && !INGREDIENT_WORDS.has(t),
        )
        score = Math.min(score, dishHasSpecific ? 0.45 : 0.55)
        // ...and the candidate is a different kind of dish ("Butter Chicken" vs "Butter Naan").
        if (candHeads.length > 0) score *= 0.75
    }

    // Visible protein/base conflict: "Chicken Tikka" vs "Paneer Tikka".
    const dishProteins = dishTokens.filter((t) => PROTEIN_WORDS.has(t))
    const candProteins = candidateTokens.filter((t) => PROTEIN_WORDS.has(t))
    if (
        dishProteins.length > 0 &&
        candProteins.length > 0 &&
        !dishProteins.some((p) => candProteins.includes(p))
    ) {
        score *= 0.8
    }

    if (sameCore) score = Math.max(score, 0.9)

    return Math.max(0, Math.min(1, score))
}

/* ----------------------------- Catalog ----------------------------- */

function toDisplayName(baseName) {
    return baseName
        .replace(IMAGE_EXT_RE, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\b([a-z])/g, (m) => m.toUpperCase())
}

let catalogCache = { at: 0, dir: '', entries: [] }
const CATALOG_TTL_MS = 60_000

export function listLocalFoodImages() {
    const now = Date.now()
    if (catalogCache.entries.length > 0 && now - catalogCache.at < CATALOG_TTL_MS) {
        return catalogCache.entries
    }
    const foodDir = resolveFoodDir()
    try {
        if (!fs.existsSync(foodDir)) return []
        const files = fs.readdirSync(foodDir).filter((f) => IMAGE_EXT_RE.test(f))
        const entries = files.map((filename) => {
            const baseName = toDisplayName(filename.replace(IMAGE_EXT_RE, ''))
            const tokens = canonicalFoodTokens(baseName)
            return {
                filename,
                baseName,
                norm: normalizeFoodText(baseName),
                normSingular: [...tokens].sort().join(' '),
                tokens,
                url: `/food/${encodeURIComponent(filename)}`,
            }
        })
        catalogCache = { at: now, dir: foodDir, entries }
        return entries
    } catch {
        return []
    }
}

/**
 * Ranks local images for a dish name, best first.
 * @returns {{ entry: object, score: number }[]}
 */
export function rankLocalFoodImages(dishName, catalog, { limit = 8, minScore = LOCAL_RELATED_SCORE } = {}) {
    if (!dishName || !Array.isArray(catalog) || catalog.length === 0) return []
    const dishTokens = canonicalFoodTokens(dishName)
    if (dishTokens.length === 0) return []
    const norm = normalizeFoodText(dishName)

    const scored = []
    for (const entry of catalog) {
        const score = entry.norm === norm ? 1 : scoreTokenMatch(dishTokens, entry.tokens)
        if (score >= minScore) scored.push({ entry, score: Math.round(score * 100) / 100 })
    }
    scored.sort((a, b) => b.score - a.score || a.entry.tokens.length - b.entry.tokens.length)
    return scored.slice(0, limit)
}

export function scoreLocalFoodImage(dishName, entry) {
    if (!entry) return 0
    return scoreTokenMatch(canonicalFoodTokens(dishName), entry.tokens)
}

export function findExactLocalFoodImage(dishName, catalog) {
    const [top] = rankLocalFoodImages(dishName, catalog, { limit: 1, minScore: 0.999 })
    return top?.entry ?? null
}

export function findLocalFoodImageMatches(dishName, catalog, limit = 6) {
    return rankLocalFoodImages(dishName, catalog, { limit }).map((s) => s.entry)
}

/**
 * Second opinion from Gemini for dishes the fuzzy matcher could not place
 * confidently. Every AI pick is re-checked with the fuzzy scorer so the model
 * can never assign a different dish type.
 * @returns {Map<string, { entry: object, score: number }>}
 */
export async function matchLocalFoodImagesWithAi(dishNames, catalog) {
    const results = new Map()
    const apiKey = process.env.GEMINI_API_KEY?.trim()
    if (!apiKey || !dishNames.length || !catalog.length) return results

    const byFilename = new Map(catalog.map((c) => [c.filename.toLowerCase(), c]))
    try {
        const prompt = [
            'Match each restaurant dish to the image file that shows the SAME kind of dish, from the list below.',
            'Rules:',
            '- Match by dish type first (biryani, roll, pizza, momos, noodles, curry, naan, dosa, shake...), never by a shared ingredient alone.',
            '- Synonyms: chowmein = noodles, frankie/kathi/wrap = roll, dimsum/dumpling = momos, chapati = roti, golgappa = pani puri.',
            '- "Egg Roll" may match a roll image, never "Egg Biryani". "Chicken 65" is a dry fried starter, not a curry.',
            '- If the dish type is not in the list, answer null. A wrong photo is worse than no photo.',
            '- Return a JSON object mapping each exact dish name to a filename from the list, or null.',
            '',
            `Dishes: ${JSON.stringify(dishNames)}`,
            `Files: ${JSON.stringify(catalog.map((c) => c.filename))}`,
        ].join('\n')

        const model = process.env.GEMINI_IMAGE_MATCH_MODEL || 'gemini-2.5-flash'
        const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(30_000),
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: { temperature: 0, responseMimeType: 'application/json' },
                }),
            },
        )
        if (!res.ok) return results
        const json = await res.json().catch(() => null)
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
        const parsed = JSON.parse(text)
        if (!parsed || typeof parsed !== 'object') return results

        for (const name of dishNames) {
            const chosen = parsed[name]
            if (typeof chosen !== 'string' || !chosen.trim()) continue
            const hit = byFilename.get(chosen.trim().toLowerCase())
            if (!hit) continue
            const score = scoreLocalFoodImage(name, hit)
            // Accept only picks that pass the dish-type guard.
            if (score >= 0.3) results.set(name, { entry: hit, score })
        }
    } catch {
        // AI is optional; fuzzy matches still apply.
    }
    return results
}
