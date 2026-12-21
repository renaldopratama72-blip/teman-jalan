import readExcelFile from 'read-excel-file/browser'
import type { TripData } from '../types'
import { mergeSheets, type Sheet } from './importSheets'

export async function importXlsx(file: File, current: TripData, year: number) {
  const sheets = (await readExcelFile(file)) as unknown as Sheet[]
  return mergeSheets(sheets, current, year)
}
