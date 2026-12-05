/**
 * A repeatable stand-in for Math.random: the same seed gives the same
 * numbers. It is the randomness of the review-load simulation, which the
 * command needs outside the tests: one piece of code, under the name the
 * tests know it by.
 */
export { repeatableRandom as seededRandom } from '../../src/learning-engine/review-load.ts'
