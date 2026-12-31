// The quiz box: always on screen, the main action until it is solved, and never in the way.
// The lesson owns the state and plays the chosen answer; this file words it and draws the box.
import { showFeedback } from './feedback.js';
import { write } from './words.js';

/** closed: the question waits. open: the answers are listed. wrong, right: one is chosen. solved. */
export function quizState({ testing, answered, correct, solved }) {
  if (!testing) return solved ? 'solved' : 'closed';
  return answered ? (correct ? 'right' : 'wrong') : 'open';
}

/** Steps carry numbers and answers carry letters, so neither is taken for the other. */
export const stepName = (i) => String(i + 1);
export const answerName = (i) => String.fromCharCode(65 + i);

/** The forward button: a skip while the quiz is unsolved, the next step once it is. */
export function forward(next, solved) {
  if (!next) return solved ? 'Finish' : 'Skip to the end';
  return (solved ? 'Next: ' : 'Skip to ') + next.short;
}

export function quizBox(root, { toggle, choose, retry }) {
  const part = (name) => root.querySelector('#' + name);
  const label = part('quizTitle'),
    question = part('question'),
    hint = part('quizHint'),
    answers = part('answers'),
    verdict = part('verdict'),
    main = part('challenge'),
    again = part('retry');
  main.onclick = toggle;
  again.onclick = retry;
  let drawn;
  return {
    /** List a lesson's answers. `skip` names one that is no answer. */
    load(names, skip) {
      drawn = null;
      answers.replaceChildren(
        ...names.map((name, i) => {
          const b = document.createElement('button');
          b.className = 'rs-btn';
          b.hidden = i === skip;
          const letter = document.createElement('span');
          letter.className = 'letter';
          letter.textContent = answerName(i);
          const text = document.createElement('span');
          write(text, name);
          b.append(letter, text);
          b.onclick = () => choose(i);
          return b;
        }),
      );
    },
    /** Draw a state. Called on every frame, so it does nothing when nothing changed. */
    render(state, { prompt, space, choice, name, reason }) {
      const key = [state, prompt, choice].join('|');
      if (key === drawn) return;
      drawn = key;
      const chosen = state === 'wrong' || state === 'right';
      root.dataset.state = state;
      label.textContent = state === 'solved' ? 'Solved' : 'Quiz';
      write(question, state === 'solved' ? space : prompt);
      answers.hidden = hint.hidden = state !== 'open';
      verdict.hidden = !chosen;
      for (const [i, b] of [...answers.children].entries())
        b.setAttribute('aria-pressed', String(chosen && i === choice));
      if (chosen)
        showFeedback(
          verdict,
          state === 'right' ? 'correct' : 'retry',
          (state === 'right' ? 'Correct' : 'Not quite') + ' · ' + name,
          reason,
        );
      main.textContent = state === 'closed' ? 'Answer' : state === 'solved' ? 'Try again' : 'Back to lesson';
      main.classList.toggle('rs-btn--primary', state === 'closed');
      main.classList.toggle('rs-btn--quiet', state !== 'closed');
      again.hidden = !chosen;
      again.textContent = state === 'right' ? 'Compare' : 'Try again';
      again.classList.toggle('rs-btn--primary', state === 'wrong');
    },
  };
}
