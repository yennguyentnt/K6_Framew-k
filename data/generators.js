/**
 * data/generators.js
 * Creates unique, randomised test data so parallel VUs never collide
 * on the same email address or username.
 */

/**
 * Generate a unique user for registration.
 * Uses VU id + timestamp to guarantee uniqueness across iterations.
 *
 * @returns {{ firstName, lastName, email, password, company }}
 * 
 */
import { randomIntBetween } from 'https://jslib.k6.io/k6-utils/1.2.0/index.js';
export function generateUser() {
  const uid = `${__VU}_${Date.now()}`;

  return {
    firstName: 'Test',
    lastName:  `User${uid}`,
    email:     `testuser_${uid}@mailtest.com`,
    password:  'Test@1234!',
    company:   'K6 QA Team',
  };
}

 
/**
 * Pick a random element from an array.
 * Handy for randomising which product a user visits.
 *
 * @param {Array} arr
 * @returns {*}
 */
export function randomItem(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
/**
 * Generate a unique GoREST user payload.
 * GoREST requires: name, gender (male/female), email (unique), status (active)
 *
 * Email uniqueness: __VU + __ITER + Date.now() makes collisions impossible
 * even across 10 concurrent VUs each running hundreds of iterations.
 */
export function generateGorestUser() {
  var uid    = String(__VU) + '_' + String(__ITER) + '_' + String(Date.now());
  var genders = ['male', 'female'];
  var firstNames = ['Alice', 'Bob', 'Carol', 'Dave', 'Eve', 'Frank', 'Grace', 'Henry'];
  var name   = firstNames[Math.floor(Math.random() * firstNames.length)] + '_' + uid;
 
  return {
    name:   name,
    gender: genders[Math.floor(Math.random() * genders.length)],
    email:  'perf_' + uid + '@mailtest.com',
    status: 'active',
  };
}
 
/**
 * Generate an update payload for a GoREST user (partial update).
 * Changes the name and status to confirm the PUT actually modifies the record.
 */
export function generateGorestUserUpdate() {
  var uid = String(__VU) + '_' + String(__ITER) + '_upd_' + String(Date.now());
  return {
    name:   'Updated_' + uid,
    status: 'inactive',
  };
}