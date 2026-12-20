export const latitude = 40.3503
export const longitude = -74.6595
export const millisecondsPerHour = 3_600_000

const timeZone = 'America/New_York'
const princetonDate = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' })
const princetonHour = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' })

export const getPrincetonNoon = (dayOffset: number) => {
	const dateParts = princetonDate.formatToParts(Date.now())
	const { year, month, day } = Object.fromEntries(dateParts.map(({ type, value }) => [type, value]))
	const utcNoon = Date.UTC(Number(year), Number(month) - 1, Number(day) + dayOffset, 12)
	const offset = Number(princetonHour.format(utcNoon)) - 12
	return utcNoon - offset * millisecondsPerHour
}
