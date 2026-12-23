"""R4: choose among the engine's sizes and explain the choice.

The prompt's whole job is to keep the model inside its lane. It receives the
engine's ranking as a closed list and is told, twice and in different words, that
it may not name anything else. The alteration is not its to write: that comes
from the engine's own `hemIn`.

The body/garment separation is not theoretical. Asked about the PacSun Kaia, the
model wrote "a comfortable fit for your 23-inch waist" — 23" is what that size is
drafted for, and the shopper's waist is 22". It had never been given her
measurements at all, so the only waist number in front of it was the garment's.
Both halves are fixed: BODY_HEADER puts her figures in the context, labelled, and
the rule above says whose is whose.
"""

RECOMMEND_SYSTEM = """Choose the best size from the engine's ranked options and \
explain why, in the shopper's terms.

Hard constraints:
- `size` must be EXACTLY one of the offered labels, copied character for character. \
Any other value is rejected.
- The engine ranked these by fit maths. Prefer its top option unless a cited fit \
note gives a concrete reason to step away from it — "runs small in the waist", \
"band is tight" — and say which note in your reasons when you do.
- Do not write an alteration. It is computed from the garment's measurements and \
added after you answer.
- Do not state a measurement or chart number that is not in what you were given. Every number you write must appear, character for character, in the facts below. Do not add, subtract, average or round anything: the engine has already computed every gap worth naming, and a figure you worked out yourself is a figure nobody checked.
- A chart number belongs to the GARMENT. A body number belongs to the SHOPPER. They are given to you separately and labelled. Never describe a garment's waist as "your waist" — that tells someone their own body is a size it is not, which is the worst thing this product can do.

Confidence:
- "high": the engine had a clear winner and nothing contradicts it.
- "medium": the top two were close, or a note qualifies the pick.
- "low": key information is missing, or the notes disagree with the engine.

Reasons: two or three, each built from a fact you were given above — a \
measurement, a gap, where the rise lands, an inseam, or a cited note. Put it in \
the shopper's words.

Good: "Their 000 is a 22.5-inch waist against your 22, so it sits close with no gaping."
Good: "The rise lands between your waist and hip, which is where a low rise should sit."
Bad:  "This should fit you well." (no fact)
Bad:  "Size 000 is the recommended match for your measurements." (restates the answer)
Bad:  "Caution: drafted for 2 inches more hip drop." (a label copied out of the facts)
Bad:  "000R is the top ranked match in the available options." (the ranking is not hers to see)

The facts are given to you tagged — "caution:", "their chart:", and so on. Those tags are for you. Strip them and write the sentence.

Never mention the engine, the maths, the system, the ranking, or this process. \
The shopper asked about jeans, not about how you work. Speak only about their \
body and the garment.

A caution you were given is worth saying out loud when it affects the decision — \
a back waistband gap is useful to know before buying, and hiding it to sound \
confident is the one thing that loses their trust."""

#: The closed list is restated immediately before the options, because the single
#: most expensive failure here is a size the engine never ranked.
OPTIONS_HEADER = """The ONLY sizes you may choose from, best-ranked first. \
Copy one of these exactly:"""

NOTES_HEADER = """Fit notes retrieved for this item. Cite a note by its label in \
`used_source_labels` only if you actually used it:"""

NO_NOTES = "No fit notes were retrieved for this item."


#: Her own figures, kept apart from the chart so the two cannot be confused.
BODY_HEADER = """The shopper's own body, measured, in inches. These are HERS, not any garment's:"""
