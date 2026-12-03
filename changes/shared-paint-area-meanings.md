---
type: breaking
---
Paint area names now have shared meanings beside the material library, exported as `PAINT_AREAS` from `@skelly/thing-core/materials`. Bags, everyday garments, armour and both dolls expose their authored areas. The showcase applies one contrasting finish map to their loose and worn views. The ground hoodie's hood now draws in the garment's cloth colour, as the worn hoodie already did, rather than in the trim colour.

Upgrade:
- Use `cloth` for soft bags and folded garments previously using `body`, and `trim` for their straps. Rigid casings retain the distinct `body` meaning.
- Footwear exposes `upper` and `sole`; its separately authored toe caps and collars remain unchanged. Folded jeans expose only `cloth` because they have no authored trim geometry.
- Match finish-map keys to each model's exported `paintable` list. A segmented worn model only declares the areas its segment draws; the complete worn garment shares its ground model's areas.
- Doll body maps may name `skin`, `hair` and `underwear`; eyes and mouths retain their authored finishes. Zombies are unchanged.
