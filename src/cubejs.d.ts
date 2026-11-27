declare module 'cubejs' {
	export default class Cube {
		static initSolver(): void;
		static random(): Cube;
		static fromString(s: string): Cube;
		asString(): string;
		solve(maxDepth?: number): string;
		move(alg: string): Cube;
	}
}
