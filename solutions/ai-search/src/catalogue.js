'use strict';

const CATEGORIES = Object.freeze(['Electronics', 'Audio', 'Accessories']);

const PRODUCTS = Object.freeze([
  { id: 1, name: 'Studio Wireless Headphones', category: 'Audio', priceGbp: 89, description: 'Over-ear noise-cancelling cans for commuting' },
  { id: 2, name: 'Pulse Gaming Headset', category: 'Audio', priceGbp: 79, description: 'Surround headset with mic for PC and console gaming' },
  { id: 3, name: 'USB-C Hub 7-in-1', category: 'Accessories', priceGbp: 45, description: 'Dongle for laptops' },
  { id: 4, name: 'Mechanical Keyboard', category: 'Electronics', priceGbp: 120, description: 'RGB keys, not for budget gaming' },
  { id: 5, name: 'Budget In-ear Buds', category: 'Audio', priceGbp: 25, description: 'Simple earbuds, no ANC' },
  { id: 6, name: 'Console Controller Grip', category: 'Accessories', priceGbp: 18, description: 'Silicone grip for gaming controllers' },
]);

module.exports = { CATEGORIES, PRODUCTS };
