import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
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

const IMAGE_EXT_RE = /\.(webp|png|jpe?g|gif|avif|svg)$/i
const STOP_WORDS = new Set([
    'with',
    'and',
    'the',
    'special',
    'classic',
    'homemade',
    'style',
    'fresh',
    'hot',
    'cold',
    'extra',
    'regular',
    'large',
    'small',
    'half',
    'full',
    'plate',
    'bowl',
    'pcs',
    'piece',
])

// Ingredient/prep modifiers that should NEVER match a completely different dish type on their own
const MODIFIER_TOKENS = new Set([
    'veg',
    'non',
    'egg',
    'chicken',
    'mutton',
    'fish',
    'prawn',
    'paneer',
    'cheese',
    'corn',
    'aloo',
    'potato',
    'mushroom',
    'soya',
    'butter',
    'masala',
    'chilli',
    'chili',
    'fried',
    'steamed',
    'steam',
    'kurkure',
    'crispy',
    'spicy',
    'schezwan',
    'tandoori',
    'afghani',
    'garlic',
    'double',
    'triple',
    'mix',
    'mixed',
    'sweet',
    'chocolate',
    'vanilla',
])

function normalizeText(value) {
    return String(value ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

// Map common Indian / Indo-Chinese / cafe dish aliases to canonical food nouns
const DISH_SYNONYMS = {
    chowmein: 'noodle',
    chowmin: 'noodle',
    chaumin: 'noodle',
    chaumine: 'noodle',
    chawmin: 'noodle',
    chawmein: 'noodle',
    hakka: 'noodle',
    spaghetti: 'pasta',
    macaroni: 'pasta',
    penne: 'pasta',
    dumpling: 'momo',
    dimsum: 'momo',
    frankie: 'roll',
    kathi: 'roll',
    wrap: 'roll',
    shawarma: 'roll',
    parantha: 'paratha',
    chapati: 'roti',
    phulka: 'roti',
    pulao: 'biryani',
    pulav: 'biryani',
    coke: 'drink',
    pepsi: 'drink',
    sprite: 'drink',
    soda: 'drink',
    beverage: 'drink',
    frappe: 'coffee',
}

function singularizeToken(token) {
    let t = token
    if (t.length > 4 && t.endsWith('es')) t = t.slice(0, -2)
    else if (t.length > 3 && t.endsWith('s')) t = t.slice(0, -1)
    return DISH_SYNONYMS[t] ?? DISH_SYNONYMS[token] ?? t
}

function tokenize(value) {
    return normalizeText(value)
        .split(' ')
        .filter((t) => t && !STOP_WORDS.has(t))
        .map(singularizeToken)
}

export function listLocalFoodImages() {
    const foodDir = resolveFoodDir()
    try {
        if (!fs.existsSync(foodDir)) return []
        const files = fs.readdirSync(foodDir).filter((f) => IMAGE_EXT_RE.test(f))
        return files.map((filename) => {
            const baseName = filename.replace(IMAGE_EXT_RE, '')
            const norm = normalizeText(baseName)
            const normSingular = tokenize(baseName).join(' ')
            return {
                filename,
                baseName,
                norm,
                normSingular,
                tokens: tokenize(baseName),
                url: `/food/${encodeURIComponent(filename)}`,
            }
        })
    } catch {
        return []
    }
}

export function findExactLocalFoodImage(dishName, catalog) {
    const norm = normalizeText(dishName)
    const normSingular = tokenize(dishName).join(' ')
    if (!norm) return null

    return (
        catalog.find(
            (entry) =>
                entry.norm === norm ||
                (normSingular && entry.normSingular === normSingular),
        ) ?? null
    )
}

function findTokenFallback(dishName, catalog) {
    const dishTokens = tokenize(dishName)
    if (dishTokens.length === 0) return null

    const lastDishToken = dishTokens[dishTokens.length - 1]
    const dishCoreTokens = dishTokens.filter((t) => !MODIFIER_TOKENS.has(t))

    let best = null
    let bestScore = 0

    for (const entry of catalog) {
        if (entry.tokens.length === 0) continue

        const lastEntryToken = entry.tokens[entry.tokens.length - 1]
        const headMatch = lastDishToken === lastEntryToken && !MODIFIER_TOKENS.has(lastDishToken)

        // Check core (non-ingredient) dish noun overlap
        let coreOverlap = 0
        for (const t of dishCoreTokens) {
            if (entry.tokens.includes(t)) coreOverlap++
        }

        // Never match purely on an ingredient modifier (e.g. "egg" in Egg Roll vs Egg Biryani)
        if (!headMatch && coreOverlap === 0) continue

        let totalOverlap = 0
        for (const t of dishTokens) {
            if (entry.tokens.includes(t)) totalOverlap++
        }

        const score =
            (headMatch ? 2.0 : 0) +
            coreOverlap * 1.0 +
            totalOverlap / Math.max(dishTokens.length, entry.tokens.length)

        if (score > bestScore) {
            bestScore = score
            best = entry
        }
    }

    return best
}

export function findLocalFoodImageMatches(dishName, catalog, limit = 6) {
    if (!dishName || !Array.isArray(catalog) || catalog.length === 0) return []

    const norm = normalizeText(dishName)
    const normSingular = tokenize(dishName).join(' ')
    const dishTokens = tokenize(dishName)
    const lastDishToken = dishTokens[dishTokens.length - 1]
    const dishCoreTokens = dishTokens.filter((t) => !MODIFIER_TOKENS.has(t))

    const scored = []
    for (const entry of catalog) {
        const isExact =
            entry.norm === norm ||
            (normSingular && entry.normSingular === normSingular)
        if (isExact) {
            scored.push({ entry, score: 100 })
            continue
        }

        if (dishTokens.length === 0 || entry.tokens.length === 0) continue

        const lastEntryToken = entry.tokens[entry.tokens.length - 1]
        const headMatch = lastDishToken === lastEntryToken && !MODIFIER_TOKENS.has(lastDishToken)

        let coreOverlap = 0
        for (const t of dishCoreTokens) {
            if (entry.tokens.includes(t)) coreOverlap++
        }
        if (!headMatch && coreOverlap === 0) continue

        let totalOverlap = 0
        for (const t of dishTokens) {
            if (entry.tokens.includes(t)) totalOverlap++
        }

        const score =
            (headMatch ? 2.0 : 0) +
            coreOverlap * 1.0 +
            totalOverlap / Math.max(dishTokens.length, entry.tokens.length)

        if (score > 0.4) {
            scored.push({ entry, score })
        }
    }

    scored.sort((a, b) => b.score - a.score)
    return scored.slice(0, limit).map((s) => s.entry)
}

export async function matchLocalFoodImagesWithAi(dishNames, catalog) {
    const results = new Map()
    if (!dishNames.length || !catalog.length) return results

    const byFilename = new Map(
        catalog.map((c) => [c.filename.toLowerCase(), c]),
    )
    const apiKey = process.env.GEMINI_API_KEY?.trim()

    if (apiKey) {
        try {
            const fileList = catalog.map((c) => c.filename)
            const prompt = [
                'You match restaurant menu dish names to the closest local food image filename from the provided list.',
                'CRITICAL RULES:',
                '- Read the FULL dish name (both dish type and ingredients) and match by DISH TYPE / CATEGORY first (e.g. roll, biryani, pizza, momo, burger, pasta, noodles, curry, naan, soup, rice, sandwich, shake), NEVER by just a shared ingredient like "Egg", "Chicken", "Paneer", "Cheese", or "Veg".',
                '- Recognize common culinary synonyms: "Chowmein" / "Chaumine" = Noodles, "Frankie" / "Kathi" / "Wrap" = Roll, "Dimsum" / "Dumpling" = Momos, "Pulao" = Biryani/Rice, "Chapati" = Roti.',
                '- Example: "Egg Chowmein" MUST match a Noodles image (like "Veg Hakka Noodles.webp" or "Chicken Hakka Noodles.webp").',
                '- Example: "Egg Roll" MUST match a Roll image (like "Chicken Spring Rolls.webp" or "Veg Roll") and MUST NEVER match "Egg Biryani.webp".',
                '- Example: "Corn Pizza" MUST match "Corn Pizza.webp" or another Pizza image.',
                '- If multiple files share the dish type, pick the one whose full name/ingredients best match the dish.',
                '- If NO file of the same/related dish type exists in the Available Files list, return null for that dish.',
                '- Return ONLY valid JSON object mapping each exact dish name to either a filename string from the list or null.',
                '',
                `Dish Names: ${JSON.stringify(dishNames)}`,
                `Available Files: ${JSON.stringify(fileList)}`,
            ].join('\n')

            const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: {
                        temperature: 0.1,
                        responseMimeType: 'application/json',
                    },
                }),
            })

            if (res.ok) {
                const json = await res.json().catch(() => null)
                const text =
                    json?.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
                const parsed = JSON.parse(text)
                if (parsed && typeof parsed === 'object') {
                    for (const name of dishNames) {
                        const chosen = parsed[name]
                        if (typeof chosen === 'string' && chosen.trim()) {
                            const hit = byFilename.get(chosen.trim().toLowerCase())
                            if (hit) results.set(name, hit)
                        }
                    }
                }
            }
        } catch {
            // Fall through to token fallback for any unmatched dishes
        }
    }

    for (const name of dishNames) {
        if (!results.has(name)) {
            const fallback = findTokenFallback(name, catalog)
            if (fallback) results.set(name, fallback)
        }
    }

    return results
}
