// The Grand Exchange takes 2% of each sale, rounded down, up to 5M per item.
// Rules: https://oldschool.runescape.wiki/w/Grand_Exchange#Convenience_fee_and_item_sink
const MAX_TAX = 5_000_000;

const OLD_SCHOOL_BOND = 13190;

// Items the game never taxes, from "Exempt from tax" on the same page
const UNTAXED = new Set([
	OLD_SCHOOL_BOND,
	// Energy potions (1 to 4 doses)
	3014, 3012, 3010, 3008,
	// Low-level ammo: bronze, iron and steel arrows and darts, mind runes
	882, 884, 886, 806, 807, 808, 558,
	// Low-level food, from shrimps to lobsters
	315, 329, 347, 351, 355, 361, 365, 379, 1891, 2140, 2142, 2309, 2327,
	// Teleport tablets, games necklace and ring of dueling
	8007, 8008, 8009, 8010, 8011, 8013, 28790, 28824, 3853, 2552,
	// Tools, from chisels to watering cans
	233, 952, 1733, 1735, 1755, 1785, 2347, 5325, 5329, 5331, 5341, 5343, 8794,
]);

export function getTax(itemId: number, price: number): number {
	if (UNTAXED.has(itemId)) return 0;
	return Math.min(Math.floor(price / 50), MAX_TAX); // 2% is 1/50
}

// What you keep per item by buying at the low price and selling at the high one
export function getMargin(
	itemId: number,
	high: number | null,
	low: number | null,
): number | null {
	if (high === null || low === null) return null;

	// A bond you've bought can't be sold again without paying a 10% fee
	if (itemId === OLD_SCHOOL_BOND) return null;

	return high - low - getTax(itemId, high);
}
