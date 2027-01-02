# Teach: a person says whether the resolver's guess is right

**MCPL. STAFF.** A page for the people building an application, not its users. It shows what someone said and the resolver's guess at which option they meant. The person answers **Yes**, picks the option they meant, or says **None of these**. That is supervised learning with the supervision made of single taps.

Open `index.html` through any static server from the repository root. Phone-sized first.

Every answer is shown with the question it answers, where in an app that question would be asked, and its choices. The question and place are the field's `title` and `description` in the vocabulary. The founder's first look at this page (2027-01-02) found it unusable without them: it showed list names ("priorities", "roles") and an empty box to type in.

The line holds only what needs a person: a model's guess, or no guess. "Pretend to be one of your users" offers recorded answers to tap; typing is optional.

## Layout

```
teach/
  index.html          the page
  lib/session.js      what a session is: records, tally, proposals, exports. No page, no model
  make_queue.mjs      record a model's guesses so the page has a line to work through
  samples/queue.json  114 recorded guesses (gemma-2-2b-it, held-out example sets)
  teach.test.mjs      the logic, and the page driven in a browser at phone width
```

## What an answer becomes

Each answer is a record: what was said, the guess, who guessed, and what the person chose. Three things come from the records, and each needs a press:

| Thing | What it is | What it is for |
|---|---|---|
| A remembered word | After an answer the list could not have known, the page asks "Remember that X means Y?" | Added to the vocabulary as `alt`. Code answers next time; no model is asked |
| Training lines | One JSON line per answer: the engine's own system text and question, and the number to answer (0 for none) | Fine-tuning a model. The question is built by `../lib/choice-prompt.js`, the same code the engine asks with |
| Answers | What was said and what was chosen | An evaluation set |

Rules the page keeps:

- Nothing is remembered without the "Remember it" press, and "Forget" removes it.
- Words given two different meanings are not added, and the page says so.
- Words that already lead to another value are refused, with the reason.
- Answers the list already covers are left out of the training lines: a model is never asked those.
- Answers stay in the page until copied or downloaded. Nothing is sent anywhere.

## Where the guesses come from

- **The line** is recorded: `make_queue.mjs` ran the chain (code, `ngram`, `edits`, then `engines/choose` with gemma-2-2b-it) over the held-out example sets and wrote each guess. The example author's own answers are not in the file; the person teaching decides.
- **Words you type** are resolved in the page by the code steps and the two native engines, with remembered words included. A model guesses them only if a resolver server (`../server/serve.mjs`) is connected; its token is typed by the person into a password box and not kept.

## What this does not show

- The four questions are made up. The page cannot yet show an application's own questions, which is what a person building one would recognise.
- After the rework it has been used only by its tests.
- The line is hand-written examples, not what real users said. MCPL's measurement events deliberately carry no typed values, so real phrases reach this page only when a person types them.
- No model has been trained on its output. The training lines have the engine's question format; no fine-tune has been run on them.
- Connecting a server is untested in a browser: the page's test runs with no model connected.
- "None of these" is not remembered. A word that should always be refused ("cheque") is asked of the model again next time.
