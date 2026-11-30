/**
 * Loads src/seeds/features.json into the "features" collection.
 *
 *   npm run seed:features            add features that are missing, leave existing ones alone
 *   npm run seed:features -- --sync  also overwrite existing features with the JSON values
 *
 * Safe to run repeatedly.
 */
import { readFile } from 'node:fs/promises'
import mongoose from 'mongoose'
import connectDatabase from '../config/database.js'
import { importFeatures } from '../modules/superAdmin/features/superFeatures.service.js'

const overwrite = process.argv.includes('--sync')
const file = new URL('./features.json', import.meta.url)

async function run() {
    const { features } = JSON.parse(await readFile(file, 'utf8'))

    await connectDatabase()
    const result = await importFeatures(features, { overwrite })

    console.log(
        `Features: ${result.created.length} created, ${result.updated.length} updated, ${result.skipped.length} already present.`,
    )
}

run()
    .catch((error) => {
        console.error('Seeding features failed:', error.message)
        process.exitCode = 1
    })
    .finally(() => mongoose.disconnect())
