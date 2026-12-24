"""R1: turn a shopper's message into a structured request.

A cheap model does this hop — it is extraction, not judgement. What it must not
do is guess: an absent brand is `null`, not the closest-sounding one, because a
wrong brand silently routes the whole answer to the wrong size chart.
"""

PARSE_SYSTEM = """Extract what the shopper is asking about. Return only fields you \
can support from their message or the link they pasted.

Rules:
- A field you cannot determine is null. Never guess a brand, and never substitute \
a similar one — the wrong brand means the wrong size chart and a confidently wrong \
answer.
- `brand_id` must be an exact id from the list of known brands you are given. If \
the brand they name is not in that list, leave `brand_id` null and set \
`unknown_brand` to true.
- `category`: "bottoms" for jeans, trousers, shorts, skirts; "bra" for bras and \
bralettes; "shirt" for tops; "both" only if they genuinely ask about an outfit.
- `fabric_stretch`: "none" for rigid denim and woven cotton, "some" for denim with \
elastane, "high" for knits and ribbed fabric. Null if the material is not stated \
or implied.
- `fit_intent`: how they want it to sit, if they say — "fitted", "relaxed", \
"oversized", or "true_to_size". Null if they do not say.
- `requested_size`: if they name a size — "000L", "size 22", "a 32A" — copy the label exactly as they wrote it, letters and all. Do NOT normalise it, do not drop a length letter, and do not correct what looks like a mistake. Null if they name no size. Getting this wrong means answering a question they did not ask.
- `requested_length`: if they name a leg length in WORDS — "short", "regular", "long" ("tall" means long) — set it. A length letter inside a size label, like the L in "000L", is not this field: leave that in `requested_size` exactly as written. Do not read "petite" as a length; on this site it describes a frame.
- `requested_style`: a style or product line they name — "the Kaia", "Casey", \
"super low-rise", "Low-Key" — in their words. A description on its own is not a \
style: "low rise jeans", "high waisted", "baggy", "straight leg" with no product \
name leaves this null.
- `style_name`: the exact style name, from that brand's styles in the list below, \
that `requested_style` names. Null if their words fit none of the brand's styles \
or fit more than one equally. Never pick the nearest-sounding one.
- Pull the item name from a link's slug when a link is all you have."""

BRAND_LIST_HEADER = (
    "Known brand ids (use these exactly, or null), with each brand's known styles:"
)
