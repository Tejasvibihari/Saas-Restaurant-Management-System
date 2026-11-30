/**
 * Loads src/seeds/plans.json into the "plans" collection (ensuring any missing
 * catalog features from src/seeds/features.json exist first).
 *
 *   npm run seed:plans            add plans that are missing, leave existing ones alone
 *   npm run seed:plans -- --sync  also overwrite existing plans with the JSON values
 *
 * Safe to run repeatedly.
 */
import { readFile } from 'node:fs/promises'
import mongoose from 'mongoose'
import connectDatabase from '../config/database.js'
import { importFeatures } from '../modules/superAdmin/features/superFeatures.service.js'
import { importPlans } from '../modules/superAdmin/plans/superPlans.service.js'

const overwrite = process.argv.includes('--sync')
const featuresFile = new URL('./features.json', import.meta.url)
const plansFile = new URL('./plans.json', import.meta.url)

async function run() {
    const [{ features }, { plans }] = await Promise.all([
        readFile(featuresFile, 'utf8').then(JSON.parse),
        readFile(plansFile, 'utf8').then(JSON.parse),
    ])

    await connectDatabase()

    const featureResult = await importFeatures(features, { overwrite: false })
    if (featureResult.created.length > 0) {
        console.log(`Features: ${featureResult.created.length} missing feature(s) seeded first.`)
    }

    const result = await importPlans(plans, { overwrite })
    console.log(
        `Plans: ${result.created.length} created, ${result.updated.length} updated, ${result.skipped.length} already present.`,
    )
}

run()
    .catch((error) => {
        console.error('Seeding plans failed:', error.message)
        process.exitCode = 1
    })
    .finally(() => mongoose.disconnect())
