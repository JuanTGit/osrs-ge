// Asks the server for something, and again once that's old. What's on the page
// stays there until the new answer comes.

import { useEffect, useState } from "react";
import { api, errorText } from "../../client/page.js";

export const MINUTE = 60 * 1000; // how long the server keeps its prices

interface Question<T> {
	askedAt: number;
	answer: Promise<T>;
	data: T | null; // the answer, once it's there
}

// Parts of the site that need the same thing share one request. Its answer is
// also there at once when you come back to a page.
const questions = new Map<string, Question<unknown>>();

const getQuestion = <T>(path: string) =>
	questions.get(path) as Question<T> | undefined;

function ask<T>(path: string, about: Partial<T>, age: number): Question<T> {
	const last = getQuestion<T>(path);
	if (last && Date.now() - last.askedAt < age) return last;

	// Forgets the ones that are too old for anything
	for (const [path, { askedAt }] of questions) {
		if (Date.now() - askedAt > 5 * MINUTE) questions.delete(path);
	}

	const answer = api<T>(path).then((data) => ({ ...data, ...about }));
	const question: Question<T> = { askedAt: Date.now(), answer, data: null };
	questions.set(path, question);
	answer.then(
		(data) => (question.data = data),
		() => questions.delete(path), // so it can be tried again
	);
	return question;
}

/**
 * Keeps rows where they are: while `isHeld`, newer data waits until it's over.
 * `isSame` says whether it's only newer, and not something else that you picked.
 */
export function useHeld<T>(
	data: T | null,
	isHeld: boolean,
	isSame: (a: T, b: T) => boolean,
): T | null {
	const [shown, setShown] = useState(data);
	const canWait = data !== null && shown !== null && isSame(data, shown);
	if (data !== shown && !(isHeld && canWait)) setShown(data);
	return shown;
}

/**
 * Gets what's at `path`, and again once that's older than `age`. `about` says what
 * it's for. It's added to the answer, because the last one stays on the page while
 * another one loads.
 */
export function useLive<T>(path: string, about: Partial<T>, age = MINUTE) {
	const [latest, setLatest] = useState<{ path: string; data: T } | null>(null);
	const [failure, setFailure] = useState<{
		path: string;
		problem: string;
	} | null>(null);
	const [tries, setTries] = useState(1);

	useEffect(() => {
		let isPicked = true;
		let askedAt = 0;

		async function update(): Promise<void> {
			const question = ask<T>(path, about, age);
			askedAt = question.askedAt;
			try {
				const data = await question.answer;
				if (!isPicked) return; // something else was picked
				setLatest({ path, data });
				setFailure(null);
			} catch (error) {
				if (isPicked) setFailure({ path, problem: errorText(error) });
			}
		}

		// Waits while the page is in the background. Looking every second means
		// that it's up to date right after you come back.
		const timer = setInterval(() => {
			if (!document.hidden && Date.now() - askedAt >= age) update();
		}, 1000);
		update();

		return () => {
			isPicked = false;
			clearInterval(timer);
		};
	}, [path, age, tries]);

	function retry(): void {
		setFailure(null);
		setTries(tries + 1);
	}

	const problem = failure?.path === path ? failure.problem : null;
	const answer =
		(latest?.path === path ? latest.data : getQuestion<T>(path)?.data) ?? null;

	// Until there's an answer, the last thing that was here stays. After a problem
	// that would be misleading.
	const last = problem === null ? (latest?.data ?? null) : null;
	return { data: answer ?? last, isOld: answer === null, problem, retry };
}
