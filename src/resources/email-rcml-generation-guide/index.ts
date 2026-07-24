import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

const GENERATION_GUIDE = `# Email RCML Generation Guide

You generate RcmlDocument JSON objects for Rule.io's email editor.

Your job is to produce structurally valid, well-laid-out email templates from a description,
then pass them through the \`generate-email-rcml-doc\` tool which applies the theme and
validates the result. Iterate on validation errors until the document is clean, then call
\`create-email-template\` to publish it.

Do NOT add color or font-family attributes to elements. Leave all theme styling to the tool
— \`applyTheme\` sets body background, section colors, text/heading/button typography, and
social link colors automatically. Only add explicit style overrides when a specific element
genuinely needs to deviate from the theme (e.g. a hero section background image).

Do NOT invent URLs. Only add \`src\` / \`href\` attributes when the user provides actual URLs.

---

## 1. RcmlDocument JSON Format

Every document is a plain JSON object. The top-level shape:

\`\`\`json
{
  "tagName": "rcml",
  "children": [
    {
      "tagName": "rc-head",
      "children": [
        {
          "tagName": "rc-attributes",
          "children": [
            { "tagName": "rc-body", "attributes": { "background-color": "#F3F3F3", "width": "600px" } }
          ]
        }
      ]
    },
    {
      "tagName": "rc-body",
      "children": [ ...sections... ]
    }
  ]
}
\`\`\`

The optional \`id\` field on any node can be omitted — the editor assigns IDs.

---

## 2. Document Structure (Hierarchy)

\`\`\`
rcml
├── rc-head              (metadata — children: rc-preview, rc-plain-text, rc-brand-style, rc-class, rc-attributes)
└── rc-body
    ├── rc-section       (row — contains 1–20 rc-column children)
    ├── rc-wrapper       (shared background around sections)
    ├── rc-loop          (iterates sections over a data source)
    └── rc-switch        (conditional sections)
        └── rc-case
            └── rc-section

rc-section
└── rc-column (1–20 columns)
    ├── rc-text
    ├── rc-heading
    ├── rc-button
    ├── rc-image
    ├── rc-logo
    ├── rc-video
    ├── rc-spacer
    ├── rc-divider
    ├── rc-social
    │   └── rc-social-element (one per network)
    ├── rc-group
    │   └── rc-column
    └── rc-raw
\`\`\`

**Rules:**
- \`rcml\` must have exactly 2 children: \`rc-head\` then \`rc-body\` (in that order).
- \`rc-body\` children must be \`rc-section\`, \`rc-wrapper\`, \`rc-loop\`, or \`rc-switch\`.
- \`rc-section\` children must all be \`rc-column\`. Maximum 20 columns.
- \`rc-column\` holds content elements. It cannot contain another \`rc-section\`.
- \`rc-switch\` children must all be \`rc-case\`. Each \`rc-case\` holds exactly one \`rc-section\`.
- \`rc-loop\` children must all be \`rc-section\`.
- \`rc-social\` children must all be \`rc-social-element\`.

---

## 3. Element Reference

### rc-head
Container for document metadata. **MUST contain a full set of children in this exact order:**

1. \`rc-brand-style\` with \`id\` — links the template to a specific brand style. Get the id from \`get-brand-style\` (via default lookup, or by id/name from the user), or from a freshly-created brand style (see \`create-brand-style\`).
2. \`rc-attributes\` — container for global style declarations (see below).
3. \`rc-preview\` — preheader text. Empty (no \`content\` property) when the user did not request a preheader, or with a plain string \`content\`.
4. \`rc-plain-text\` — plain-text version of the email body. Use a simple Lorem block with \`%Link:WebBrowser%\` and \`%Link:Unsubscribe%\` tokens (see canonical example in Section 6).
5. \`rc-font\` × N — one entry per custom web font used by the brand style. Extract font URLs from the theme's \`fonts\` field. Skip for system fonts (Arial, Verdana, etc.).

**Critical:** an empty \`rc-head\` (or one missing \`rc-attributes\`) crashes editor v6 with runtime error \`No attributes node found in head\`, causing a white screen. See Section 6 for the complete canonical example.

### rc-attributes
Container for element-level attribute defaults applied throughout the document. **Required inside rc-head.** Contains the following children **in this order** (populate values from the derived email theme):

1. **Tag defaults** — one child per element type that needs a default:
   - \`rc-body\` with \`background-color\` (theme background / brand \`side\` color).
   - \`rc-section\` with \`background-color\` (theme body / brand \`light\` color).
   - \`rc-button\` with \`background-color\` (theme primary / brand \`accent\` color).
2. **Logo class** — \`rc-class name="rcml-logo-style"\` with \`src\` = brand logo URL from theme.
3. **Social defaults** — \`rc-social\` containing exactly these 6 \`rc-social-element\` entries in this order, with these exact href values (Rule's canonical defaults). Do NOT add trailing slashes, do NOT rewrite the domains — write them verbatim:

    | name | fallback href (verbatim, no trailing slash) |
    |------|---------------------------------------------|
    | \`facebook\`  | \`https://facebook.com\`      |
    | \`instagram\` | \`https://www.instagram.com\` |
    | \`linkedin\`  | \`https://www.linkedin.com\`  |
    | \`tiktok\`    | \`https://www.tiktok.com\`    |
    | \`x\`         | \`https://www.x.com\`         |
    | \`web\`       | \`https://www.website.com\`   |

    If the brand style's \`links\` field explicitly contains a href for a specific network (e.g. \`theme.links.facebook = "http://facebook.com/example/default"\`), use that exact string. Otherwise fall back to the value from the table above, character-for-character, no additions.
4. **Brand color class** — \`rc-class name="rcml-brand-color"\` with \`background-color\` (theme secondary / brand \`brand\` color).
5. **Typography classes** (7 total, all with same font-family per role):
   - \`rc-class name="rcml-p-style"\`: body font, size \`16px\`, weight \`400\`, color from theme text, line-height \`120%\`, letter-spacing \`0em\`, style \`normal\`, decoration \`none\`.
   - \`rc-class name="rcml-h1-style"\`: title font, size \`36px\`, weight \`700\`, color from theme text.
   - \`rc-class name="rcml-h2-style"\`: title font, size \`28px\`, weight \`700\`.
   - \`rc-class name="rcml-h3-style"\`: title font, size \`24px\`, weight \`700\`.
   - \`rc-class name="rcml-h4-style"\`: title font, size \`18px\`, weight \`700\`.
   - \`rc-class name="rcml-label-style"\`: body font, size \`14px\`, weight \`400\`, color \`#FFFFFF\` (button label). All classes share \`line-height: "120%"\`, \`letter-spacing: "0em"\`, \`font-style: "normal"\`, \`text-decoration: "none"\`.

The full canonical rc-attributes example is in Section 6.

### rc-preview
Preheader text shown next to the subject line in inbox lists.
**\`content\` must be a plain string** — NOT a ProseMirror doc, unlike \`rc-text\` /
\`rc-heading\` / \`rc-button\`. Any object shape causes validation error
\`ATTR_INVALID_VALUE: must be string\`.

Canonical form:
\`\`\`json
{ "tagName": "rc-preview", "content": "Welcome to our store" }
\`\`\`

### rc-plain-text
Plain-text fallback body for mail clients that don't render HTML.

### rc-body
The email content root. Attributes applied by \`applyTheme\` — omit \`attributes\` unless
you need to explicitly override the body background or width.

Key attributes (all optional):
| Attribute          | Format  | Default  | Notes                       |
|--------------------|---------|----------|-----------------------------|
| \`background-color\` | color   | —        | Outer canvas background     |
| \`width\`            | px      | \`600px\`  | Email max-width             |

### rc-section
A row container. Must contain at least one \`rc-column\`.

Key attributes (all optional):
| Attribute          | Format              | Default      | Notes                        |
|--------------------|---------------------|--------------|------------------------------|
| \`background-color\` | color               | —            | Section background           |
| \`background-url\`   | url                 | —            | Background image             |
| \`background-repeat\`| \`repeat\`/\`no-repeat\`| \`repeat\`     |                              |
| \`background-size\`  | e.g. \`cover\`        | \`auto\`       |                              |
| \`padding\`          | padding (CSS 4-val) | \`20px 0\`     | Section outer spacing        |
| \`text-align\`       | left/center/right/justify | \`center\` |                           |
| \`full-width\`       | \`full-width\`/\`false\` | —           | Stretch to viewport width    |
| \`hide\`             | \`desktop\`/\`mobile\` | —            | Responsive visibility        |
| \`border\`           | border shorthand    | \`none\`       |                              |
| \`border-radius\`    | radius              | —            |                              |
| \`direction\`        | \`ltr\`/\`rtl\`         | \`ltr\`        |                              |

### rc-wrapper
Groups sections under a shared background/padding. Use to visually frame a block of sections.

Accepts same attributes as \`rc-section\` except \`text-align\`, \`hide\`, \`direction\`.
Children must be \`rc-section\` or \`rc-switch\`.

### rc-column
A horizontal unit inside a section. Stacks its children vertically.

Key attributes (all optional):
| Attribute           | Format          | Default | Notes                       |
|---------------------|-----------------|---------|------------------------------|
| \`width\`             | px or %         | —       | Column width (auto if omitted) |
| \`padding\`           | padding         | —       | Inner spacing                |
| \`vertical-align\`    | top/middle/bottom | \`top\`| Column vertical alignment    |
| \`background-color\`  | color           | —       | Column background            |
| \`border\`            | border shorthand| —       |                              |
| \`border-radius\`     | radius          | —       |                              |
| \`inner-background-color\` | color      | —       | Inner cell background        |

### rc-text
Body text with ProseMirror content (see section 4).

Key attributes (all optional):
| Attribute         | Format      | Default      | Notes                        |
|-------------------|-------------|--------------|------------------------------|
| \`align\`           | left/center/right/justify | \`left\` |                    |
| \`color\`           | color       | —            | Text color (theme sets this) |
| \`font-family\`     | font string | —            | Font (theme sets this)       |
| \`font-size\`       | px          | —            |                              |
| \`font-weight\`     | 100–900     | —            |                              |
| \`font-style\`      | normal/italic/oblique | —  |                              |
| \`line-height\`     | px or %     | —            |                              |
| \`padding\`         | padding     | \`0 0 20px 0\` |                              |
| \`text-decoration\` | none/underline/overline/line-through | — | |
| \`text-transform\`  | capitalize/uppercase/lowercase | — |     |
| \`rc-class\`        | string      | —            | Reference a named rc-class   |

### rc-heading
Heading text with ProseMirror content. Same attributes as \`rc-text\` plus \`background-color\`.

### rc-button
Clickable button with ProseMirror label content.

Key attributes (all optional):
| Attribute            | Format      | Default      | Notes                         |
|----------------------|-------------|--------------|-------------------------------|
| \`href\`               | url         | —            | Click destination             |
| \`background-color\`   | color       | —            | Button fill (theme sets this) |
| \`color\`              | color       | —            | Label color (theme sets this) |
| \`align\`              | left/center/right | \`center\` |                             |
| \`border-radius\`      | radius      | \`8px\`        |                               |
| \`inner-padding\`      | padding     | \`10px 16px\`  | Space inside button           |
| \`padding\`            | padding     | \`0 0 20px 0\` | Space outside button          |
| \`font-size\`          | px          | —            |                               |
| \`font-weight\`        | 100–900     | —            |                               |
| \`width\`              | px or %     | —            |                               |
| \`target\`             | _blank/_self | —           |                               |

### rc-image
Responsive image. Provide \`src\` only if the user gave a URL.

Key attributes:
| Attribute      | Format   | Default   | Notes                      |
|----------------|----------|-----------|----------------------------|
| \`src\`          | url      | —         | Image URL (required for rendering) |
| \`alt\`          | string   | \`""\`      | Accessibility text         |
| \`width\`        | px       | —         | Image display width        |
| \`align\`        | left/center/right | \`center\` |                 |
| \`href\`         | url      | —         | Click-through link         |
| \`padding\`      | padding  | \`0 0 20px\`|                            |
| \`fluid-on-mobile\` | true/false | —     | Full-width on mobile       |
| \`border-radius\`| radius   | —         |                            |

### rc-logo
Brand logo image. If a brand style is set up, the logo URL comes from the brand.
Omit \`src\` to inherit from brand style; provide it only when the user gives a URL.

**Always set \`width="96px"\`** — Rule's standard logo width. Without an explicit width the campaign preview stretches the logo to the full column width (~600px), which looks oversized. See rule 13a in Section 7.

Same attributes as \`rc-image\` plus \`rc-class\`.

### rc-video
Video thumbnail with a play-button overlay.

Key attributes:
| Attribute    | Format | Notes                              |
|--------------|--------|------------------------------------|
| \`src\`        | url    | Thumbnail image URL                |
| \`button-url\` | url    | Link when play button is clicked   |
| \`alt\`        | string | Alt text                           |
| \`width\`      | px     | Display width                      |

### rc-spacer
Vertical whitespace between elements.
\`\`\`json
{ "tagName": "rc-spacer", "attributes": { "height": "32px" } }
\`\`\`

Key attributes: \`height\` (px, default \`32px\`), \`padding\`.

### rc-divider
Horizontal rule.
\`\`\`json
{ "tagName": "rc-divider", "attributes": { "border-color": "#e0e0e0", "border-width": "1px" } }
\`\`\`

Key attributes: \`border-color\` (color, default \`#000000\`), \`border-style\` (default \`solid\`),
\`border-width\` (px, default \`1px\`), \`width\` (px or %, default \`100%\`).

### rc-social
Social icon link row. Contains \`rc-social-element\` children.

Key attributes: \`mode\` (\`horizontal\`/\`vertical\`, default \`horizontal\`), \`align\` (default \`center\`),
\`icon-size\` (px or %, default \`20px\`).

### rc-social-element
A single social-network icon link. Place inside \`rc-social\`.

Key attributes:
| Attribute    | Notes                                              |
|--------------|----------------------------------------------------|
| \`name\`       | Network identifier: \`email\`, \`facebook\`, \`groupme\`, \`instagram\`, \`itunes\`, \`kik\`, \`linkedin\`, \`messenger\`, \`periscope\`, \`pinterest\`, \`reddit\`, \`skype\`, \`snapchat\`, \`tiktok\`, \`web\`, \`whatsapp\`, \`x\`, \`youtube\` |
| \`href\`       | Link URL (only if user provided)                   |
| \`icon-color\` | \`brand\`/\`black\`/\`white\` (default \`brand\`)           |
| \`icon-shape\` | \`original\`/\`circle\`/\`square\` (default \`original\`)   |
| \`icon-size\`  | px or %                                            |

### rc-loop
Iterates template sections over a data source.

Required attributes: \`loop-type\` (\`news-feed\`/\`remote-content\`/\`custom-field\`/\`xml-doc\`),
\`loop-value\` (source identifier). Optional: \`loop-max-iterations\`.

### rc-switch / rc-case
Renders the first matching conditional branch.

\`rc-switch\` has no attributes. \`rc-case\` attributes:
- \`case-type\`: \`default\`, \`segment\`, \`tag\`, \`custom-field\`
- \`case-property\`: numeric ID (for segment/tag/custom-field types)
- \`case-condition\`: \`eq\` or \`ne\`
- \`case-value\`: string or number to match against

---

## 4. ProseMirror Content Format

\`rc-text\`, \`rc-heading\`, and \`rc-button\` carry a \`content\` field with ProseMirror JSON.

### Minimal structure
\`\`\`json
{
  "type": "doc",
  "content": [
    {
      "type": "paragraph",
      "content": [
        { "type": "text", "text": "Your text here" }
      ]
    }
  ]
}
\`\`\`

### Block node types
| Type           | Notes                                        |
|----------------|----------------------------------------------|
| \`paragraph\`    | Standard paragraph block                     |
| \`bullet-list\`  | Unordered list; children are \`list-item\`. Requires \`attrs: { spread: false }\`. Only valid in \`rc-text\` / \`rc-heading\` (not \`rc-button\`). |
| \`ordered-list\` | Ordered list; children are \`list-item\`. Requires \`attrs: { order: 1, spread: false }\`. Only valid in \`rc-text\` / \`rc-heading\`. |
| \`list-item\`    | List entry. Requires \`attrs: { label: "", "list-type": "bullet", spread: "false" }\`. Child is a \`paragraph\`. |

### Inline node types
| Type           | Notes                                                         |
|----------------|---------------------------------------------------------------|
| \`text\`         | Plain text run — requires \`"text"\` field                     |
| \`hardBreak\`    | Line break (no fields needed)                                 |
| \`placeholder\`  | Merge field — requires \`attrs\` (see below)                   |

### Inline marks (applied to text nodes via \`"marks"\` array)
| Mark type | Attrs                                                    |
|-----------|----------------------------------------------------------|
| \`font\`   | \`font-weight\` (100–900), \`font-style\` (italic), \`text-decoration\`, \`color\` (hex), \`font-size\` (px), \`font-family\` |
| \`link\`   | \`href\` (url), \`target\` (\_blank/\_self), \`rel\`           |

### Example: bold text with a link
\`\`\`json
{
  "type": "doc",
  "content": [
    {
      "type": "paragraph",
      "content": [
        {
          "type": "text",
          "text": "Shop now",
          "marks": [
            { "type": "font", "attrs": { "font-weight": "700" } },
            { "type": "link", "attrs": { "href": "https://example.com", "target": "_blank" } }
          ]
        }
      ]
    }
  ]
}
\`\`\`

### Example: unordered list
\`\`\`json
{
  "type": "doc",
  "content": [
    {
      "type": "bullet-list",
      "attrs": { "spread": false },
      "content": [
        {
          "type": "list-item",
          "attrs": { "label": "", "list-type": "bullet", "spread": "false" },
          "content": [
            { "type": "paragraph", "content": [{ "type": "text", "text": "First item" }] }
          ]
        },
        {
          "type": "list-item",
          "attrs": { "label": "", "list-type": "bullet", "spread": "false" },
          "content": [
            { "type": "paragraph", "content": [{ "type": "text", "text": "Second item" }] }
          ]
        }
      ]
    }
  ]
}
\`\`\`

### Placeholder (merge field)
\`\`\`json
{
  "type": "placeholder",
  "attrs": {
    "fieldName": "Subscriber.FirstName",
    "fieldId": 169233,
    "type": "Subscriber",
    "maxLength": null,
    "original": "[Subscriber:169233]"
  }
}
\`\`\`

Placeholder \`type\` values: \`CustomField\`, \`Subscriber\`, \`User\`, \`RemoteContent\`, \`Date\`.

### Rules
- \`content\` must be a \`{ "type": "doc", ... }\` object — never a plain string.
- Every \`text\` node must have a non-empty \`"text"\` field.
- Do not include empty \`"marks": []\` — omit the field instead.
- A \`doc\` with no content blocks is invalid; include at least one \`paragraph\`.
- Lists (\`rc-text\`/\`rc-heading\` only — not \`rc-button\`) use kebab-case types with required \`attrs\`.
  Each \`list-item\` must contain a \`paragraph\`.

---

## 5. Attribute Value Formats

| Format name     | Examples                                       |
|-----------------|------------------------------------------------|
| **color**       | \`#ffffff\`, \`#1D4ED8\`, \`#000\` (3-digit ok)    |
| **px**          | \`14px\`, \`600px\`, \`32px\`                       |
| **px or %**     | \`50%\`, \`300px\`                                 |
| **padding**     | \`20px\` (all sides), \`20px 0\` (v h), \`10px 16px 10px 16px\` |
| **border**      | \`none\`, \`1px solid #cccccc\`                    |
| **border-radius**| \`8px\`, \`4px 4px 0 0\`                          |
| **url**         | Full HTTPS URL string                          |
| **font-weight** | Quoted string: \`"400"\`, \`"700"\`, \`"900"\`       |
| **font-style**  | \`"normal"\`, \`"italic"\`, \`"oblique"\`            |
| **align**       | \`"left"\`, \`"center"\`, \`"right"\`                |
| **text-align**  | \`"left"\`, \`"center"\`, \`"right"\`, \`"justify"\`  |

---

## 6. Common Layout Patterns

### Minimal valid document
\`\`\`json
{
  "tagName": "rcml",
  "children": [
    { "tagName": "rc-head", "children": [] },
    {
      "tagName": "rc-body",
      "children": [
        {
          "tagName": "rc-section",
          "children": [
            {
              "tagName": "rc-column",
              "children": [
                {
                  "tagName": "rc-text",
                  "content": {
                    "type": "doc",
                    "content": [
                      { "type": "paragraph", "content": [{ "type": "text", "text": "Hello!" }] }
                    ]
                  }
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}
\`\`\`

### Header with logo (1 column)
\`\`\`json
{
  "tagName": "rc-section",
  "attributes": { "padding": "20px 0" },
  "children": [
    {
      "tagName": "rc-column",
      "children": [
        { "tagName": "rc-logo", "attributes": { "width": "96px" } }
      ]
    }
  ]
}
\`\`\`

### Hero: heading + text + CTA button (1 column, centered)
\`\`\`json
{
  "tagName": "rc-section",
  "attributes": { "padding": "40px 0", "text-align": "center" },
  "children": [
    {
      "tagName": "rc-column",
      "children": [
        {
          "tagName": "rc-heading",
          "attributes": { "align": "center" },
          "content": {
            "type": "doc",
            "content": [
              { "type": "paragraph", "content": [{ "type": "text", "text": "Big headline here" }] }
            ]
          }
        },
        {
          "tagName": "rc-text",
          "attributes": { "align": "center" },
          "content": {
            "type": "doc",
            "content": [
              { "type": "paragraph", "content": [{ "type": "text", "text": "Supporting description text." }] }
            ]
          }
        },
        {
          "tagName": "rc-button",
          "attributes": { "align": "center", "href": "https://example.com" },
          "content": {
            "type": "doc",
            "content": [
              { "type": "paragraph", "content": [{ "type": "text", "text": "Shop now" }] }
            ]
          }
        }
      ]
    }
  ]
}
\`\`\`

### Two-column layout (image left, text right)
\`\`\`json
{
  "tagName": "rc-section",
  "children": [
    {
      "tagName": "rc-column",
      "attributes": { "width": "50%" },
      "children": [
        { "tagName": "rc-image", "attributes": { "src": "https://example.com/img.png", "alt": "Product photo", "width": "280px" } }
      ]
    },
    {
      "tagName": "rc-column",
      "attributes": { "width": "50%", "padding": "20px", "vertical-align": "middle" },
      "children": [
        {
          "tagName": "rc-heading",
          "content": { "type": "doc", "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Product name" }] }] }
        },
        {
          "tagName": "rc-text",
          "content": { "type": "doc", "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Short product description." }] }] }
        }
      ]
    }
  ]
}
\`\`\`

### Footer with social icons and plain text
\`\`\`json
{
  "tagName": "rc-section",
  "attributes": { "padding": "20px 0" },
  "children": [
    {
      "tagName": "rc-column",
      "children": [
        {
          "tagName": "rc-social",
          "attributes": { "align": "center", "mode": "horizontal" },
          "children": [
            { "tagName": "rc-social-element", "attributes": { "name": "facebook", "href": "https://facebook.com/example" } },
            { "tagName": "rc-social-element", "attributes": { "name": "instagram", "href": "https://instagram.com/example" } }
          ]
        },
        {
          "tagName": "rc-text",
          "attributes": { "align": "center", "font-size": "12px" },
          "content": {
            "type": "doc",
            "content": [
              { "type": "paragraph", "content": [{ "type": "text", "text": "© 2025 Company Name · Unsubscribe" }] }
            ]
          }
        }
      ]
    }
  ]
}
\`\`\`

### rc-head (canonical full structure)

This is the exact shape editor v6 expects. Fill in values from the derived email theme (result of \`brand-style-to-email-theme\`):

\`\`\`json
{
  "tagName": "rc-head",
  "children": [
    { "tagName": "rc-brand-style", "attributes": { "id": "<brandStyleId>" } },
    {
      "tagName": "rc-attributes",
      "children": [
        { "tagName": "rc-body", "attributes": { "background-color": "<theme.background>" } },
        { "tagName": "rc-section", "attributes": { "background-color": "<theme.body>" } },
        { "tagName": "rc-button", "attributes": { "background-color": "<theme.primary>" } },
        { "tagName": "rc-class", "attributes": { "name": "rcml-logo-style", "src": "<theme.logoUrl>" } },
        {
          "tagName": "rc-social",
          "children": [
            { "tagName": "rc-social-element", "attributes": { "name": "facebook", "href": "https://facebook.com" } },
            { "tagName": "rc-social-element", "attributes": { "name": "instagram", "href": "https://www.instagram.com" } },
            { "tagName": "rc-social-element", "attributes": { "name": "linkedin", "href": "https://www.linkedin.com" } },
            { "tagName": "rc-social-element", "attributes": { "name": "tiktok", "href": "https://www.tiktok.com" } },
            { "tagName": "rc-social-element", "attributes": { "name": "x", "href": "https://www.x.com" } },
            { "tagName": "rc-social-element", "attributes": { "name": "web", "href": "https://www.website.com" } }
          ]
        },
        { "tagName": "rc-class", "attributes": { "name": "rcml-brand-color", "background-color": "<theme.secondary>" } },
        {
          "tagName": "rc-class",
          "attributes": {
            "name": "rcml-p-style",
            "font-family": "'<theme.bodyFont>', sans-serif",
            "font-size": "16px",
            "color": "<theme.textColor>",
            "line-height": "120%",
            "letter-spacing": "0em",
            "font-weight": "400",
            "font-style": "normal",
            "text-decoration": "none"
          }
        },
        {
          "tagName": "rc-class",
          "attributes": {
            "name": "rcml-h1-style",
            "font-family": "'<theme.titleFont>', sans-serif",
            "font-size": "36px",
            "color": "<theme.textColor>",
            "line-height": "120%",
            "letter-spacing": "0em",
            "font-weight": "700",
            "font-style": "normal",
            "text-decoration": "none"
          }
        },
        {
          "tagName": "rc-class",
          "attributes": {
            "name": "rcml-h2-style",
            "font-family": "'<theme.titleFont>', sans-serif",
            "font-size": "28px",
            "color": "<theme.textColor>",
            "line-height": "120%",
            "letter-spacing": "0em",
            "font-weight": "700",
            "font-style": "normal",
            "text-decoration": "none"
          }
        },
        {
          "tagName": "rc-class",
          "attributes": {
            "name": "rcml-h3-style",
            "font-family": "'<theme.titleFont>', sans-serif",
            "font-size": "24px",
            "color": "<theme.textColor>",
            "line-height": "120%",
            "letter-spacing": "0em",
            "font-weight": "700",
            "font-style": "normal",
            "text-decoration": "none"
          }
        },
        {
          "tagName": "rc-class",
          "attributes": {
            "name": "rcml-h4-style",
            "font-family": "'<theme.titleFont>', sans-serif",
            "font-size": "18px",
            "color": "<theme.textColor>",
            "line-height": "120%",
            "letter-spacing": "0em",
            "font-weight": "700",
            "font-style": "normal",
            "text-decoration": "none"
          }
        },
        {
          "tagName": "rc-class",
          "attributes": {
            "name": "rcml-label-style",
            "font-family": "'<theme.bodyFont>', sans-serif",
            "font-size": "14px",
            "color": "#FFFFFF",
            "line-height": "120%",
            "letter-spacing": "0em",
            "font-weight": "400",
            "font-style": "normal",
            "text-decoration": "none"
          }
        }
      ]
    },
    { "tagName": "rc-preview" },
    {
      "tagName": "rc-plain-text",
      "content": {
        "type": "text",
        "text": "Klicka här för att läsa mailet på webben: %Link:WebBrowser%\\n\\nLorem ipsum dolor sit amet\\n\\nLorem ipsum dolor sit amet, consectetuer adipiscing elit.\\n\\n---\\nKlicka här för att avregistrera dig från detta nyhetsbrev: %Link:Unsubscribe%\\nskickat med Rule - http://www.rule.se"
      }
    },
    { "tagName": "rc-font", "attributes": { "name": "'<theme.titleFont>'", "href": "<theme.titleFontUrl>" } },
    { "tagName": "rc-font", "attributes": { "name": "'<theme.bodyFont>'", "href": "<theme.bodyFontUrl>" } }
  ]
}
\`\`\`

Notes:
- Replace all \`<...>\` placeholders with concrete values from the theme object.
- The 6 \`rc-social-element\` href values above are Rule's canonical fallbacks. **Use them verbatim** — do NOT add trailing slashes, do NOT rewrite domains. Only replace a specific one with a brand-style href when \`theme.links\` explicitly contains that network (e.g. \`theme.links.facebook = "http://facebook.com/example/default"\` → use that string exactly; if \`theme.links.facebook\` is absent, use \`https://facebook.com\` from the table). Editor v6 marks the brand style as "Custom" when social hrefs deviate from these canonical values.
- \`rc-preview\` with no \`content\` = no preheader. To include preheader, add \`"content": "Preheader text"\` (plain string, not ProseMirror).
- Skip \`rc-font\` entries for system fonts (Arial, Verdana, Helvetica, Georgia, Times New Roman, Courier New, etc.).
- If any theme slot is missing, fall back to sensible defaults: background \`#F3F3F3\`, body \`#FFFFFF\`, primary \`#05CC87\`, secondary \`#F6F8F9\`, textColor \`#0F0F1F\`, titleFont \`'Arial', sans-serif\`, bodyFont \`'Arial', sans-serif\`.

---

## 7. Generation Rules

1. Always include both \`rc-head\` and \`rc-body\` as the only two children of \`rcml\`.
2. Always output valid JSON — all string values must be quoted, no trailing commas.
3. Do not add color or font-family attributes. \`applyTheme\` sets them.
4. Leave \`src\` and \`href\` attributes empty or omit them when no URL is available.
5. Every \`rc-text\`, \`rc-heading\`, and \`rc-button\` must have a \`content\` field with a valid ProseMirror doc.
6. A ProseMirror \`text\` node must have a non-empty \`"text"\` field.
7. \`rc-section\` must contain at least one \`rc-column\`.
8. In any section with more than one \`rc-column\`, every column MUST have a \`width\` as a percentage, and all widths must sum to 100% (e.g. 50%/50%, 33%/33%/34%). Never use pixel widths in multi-column sections — the editor only accepts percentages when multiple columns are present.
9. Use \`rc-logo\` (without \`src\`) for the brand logo so the theme can supply it. Always set \`width="96px"\` — see rule 13a.
10. Use \`rc-spacer\` between sections for vertical breathing room.
11. \`rc-head\` MUST include the full canonical structure — see Section 6 for the exact shape. It always contains, in this order:
    - \`rc-brand-style\` (id from theme brandStyleId).
    - \`rc-attributes\` with a complete set of children: tag defaults for \`rc-body\` / \`rc-section\` / \`rc-button\`, then \`rc-class name="rcml-logo-style"\`, then \`rc-social\` with 6 elements, then \`rc-class name="rcml-brand-color"\`, then all 6 typography classes (rcml-p-style, rcml-h1-style through rcml-h4-style, rcml-label-style).
    - \`rc-preview\` (empty tag when no preheader; with plain-string \`content\` otherwise).
    - \`rc-plain-text\` with the standard Lorem fallback content (see Section 6).
    - \`rc-font\` entries for each custom web font (skip system fonts).
    An empty rc-head — or one missing any part of \`rc-attributes\` — breaks editor v6 with \`No attributes node found in head\` and the template canvas renders as a blank screen.

12. **Inline vs global style choice (scope-based).** When the user requests style changes:
    - "All buttons should be green" / "All headings in Arial" → **global**: update the corresponding tag default in \`rc-attributes\` (e.g. \`rc-button.background-color\`) OR the class declaration in \`rc-attributes\` (e.g. \`rcml-label-style.color\`).
    - "The button in the hero section should be green" / "The second heading in Verdana" → **inline**: add attributes directly on that specific element in \`rc-body\`; do NOT modify head.
    - Template has only one element of that type (e.g. single button) → **inline** on that element. Simpler, and if the user later adds another element via the editor it will pick up the class defaults.

13. **rc-image without a user-provided URL.** Use \`src="https://app.rule.io/img/editor/image.png"\` — Rule's standard placeholder image. Never leave \`src\` empty for an rc-image the user asked for.

13a. **rc-logo default width.** Always set \`width="96px"\` on every \`rc-logo\` element. This is Rule's standard logo width. Without an explicit width, the campaign preview renders the logo stretched to the full column width (undesirable — the logo looks oversized), while editor v6 still respects the class defaults. Set a different width only when the user explicitly requests it (e.g. "make the logo 200px wide").

13b. **font-family format.** Two rules — different for CSS attributes and for the \`rc-font\` declaration:

    - **Font family in CSS attributes** (\`font-family\` on \`rc-class\`, or as an inline override on \`rc-heading\` / \`rc-text\` / \`rc-button\` / \`rc-body\`): wrap the font name in single quotes AND append \`, sans-serif\` as fallback.
      - Correct: \`"font-family": "'Playfair Display Bold', sans-serif"\`, \`"font-family": "'Arial', sans-serif"\`.
      - Wrong: \`"font-family": "Playfair Display Bold"\` (no quotes, no fallback), \`"font-family": "Arial"\` (no fallback).

    - **Font declaration name on \`rc-font\`**: wrap in single quotes but do NOT append the fallback — this is not a CSS property but the font's identifier the browser matches against \`@font-face src\`.
      - Correct: \`"name": "'Playfair Display Bold'"\`.
      - Wrong: \`"name": "'Playfair Display Bold', sans-serif"\` (fallback breaks matching), \`"name": "Playfair Display Bold"\` (missing quotes if the name contains spaces).

    The \`sans-serif\` CSS fallback is used unconditionally in CSS attributes regardless of whether the primary font is a sans or a serif face; Rule's default templates follow this convention because \`sans-serif\` is the most readable fallback in email clients that cannot load the custom font.

14. **Brand style scope rules.** The \`rc-brand-style\` id in rc-head governs which brand's colors and fonts fill the class declarations. Inside the \`create-email-campaign\` and \`create-email-template\` workflow prompts, the \`create-brand-style\` tool is out of scope — brand-style creation is only available as a separate user-invoked slash command (\`/mcp__rule-mcp__create-brand-style\`). Within a template/campaign workflow, decide the \`rc-brand-style\` id with only these three scenarios:

    **A. User names an existing brand style by id or name.** Examples: "use brand style 42", "use SDK brand", "with the Playfair-Sharpie brand". Action: call \`get-brand-style\` with that id or name, then generate rc-head fully from the returned brand's theme.

    **B. User mentions custom colors without naming a brand.** Examples: "primary color green", "with a green CTA button", "use these colors: #22C55E and #F59E0B", "make the buttons #FF6B35", "primary #22C55E, secondary #F59E0B". Action, silently and without user confirmation:
    - Call \`get-brand-style\` with no arguments (account default). Use it as the base.
    - Apply the mentioned colors as inline or global overrides per rule 12 (scope-based). Do NOT call \`create-brand-style\` — brand-style creation is out of workflow scope.
    - Do NOT change the existing \`rc-brand-style\` id in rc-head.

    **In scenario B, you MUST NOT:**
    - Call \`create-brand-style\` for any reason. The tool is out of scope for this workflow. Even if the user's color specification looks like a full palette, treat it as template-level overrides, not a brand.
    - Ask the user to choose between reusing an existing brand style, creating a new one, or applying overrides. Do not offer such a choice at all — the choice is already made: apply overrides.
    - Suggest, mention, or hint at any brand style from a previous conversation, previous template, or previous campaign. Every workflow invocation is independent; brand styles from prior sessions are not visible to the current template.
    - Reuse a brand style id that appeared in an earlier user message or tool result unless the user explicitly names it by id or name in the current request (which would make it scenario A, not B).

    Any deviation from this — asking the user, listing brand style options, reusing a previous palette, calling \`create-brand-style\` — is a workflow violation.

    **This restriction applies to plans and proposals as well as execution.** If your workflow style is to propose a plan to the user before acting (e.g. per a "no autonomous actions" preference), do NOT include \`create-brand-style\` as any step in that plan under scenarios A or B. The out-of-scope restriction applies before user confirmation, not after — meaning \`create-brand-style\` must not appear in your intent, plan, or proposal, not just in your final action. If your natural instinct is to open the plan with "1. create-brand-style ...", replace it with "1. get-brand-style (no arguments, account default) — apply the user's colors as overrides per rule 12".

    **C. Nothing mentioned about brand or colors.** Action: call \`get-brand-style\` with no arguments to fetch the account default. Generate rc-head fully from its theme, no overrides.

    **Creating a new brand style (user-driven, outside this workflow).** If a user genuinely needs a new brand style, they invoke \`/mcp__rule-mcp__create-brand-style\` themselves. That is a separate command that runs on its own. After the new brand style exists, they can reference it here by id or name via scenario A. Never call \`create-brand-style\` from inside \`create-email-campaign\` or \`create-email-template\`.

    **brandStyleId parameter for create-default-email-campaign / create-email-template.** These tools require a numeric \`brandStyleId\`. The id is chosen deterministically by the scenario, not by asking the user:
    - Scenario A → the id returned by \`get-brand-style\` for the user-named brand.
    - Scenario B → the id returned by \`get-brand-style\` (no arguments) — i.e. the account default brand id. The user's colors become overrides on top of this default; the \`brandStyleId\` itself stays as the default's id.
    - Scenario C → same as B, the account default brand id.

    Do NOT ask the user "which brand style should I use for brandStyleId" or "should I create a new one to have an id" — the id is already determined by the scenario above. The user's memory preference for confirming actions before executing (e.g. "no autonomous actions") applies to the plan-vs-execute boundary and to file/git operations, not to which scenario branch you take within this workflow. Rule 14 makes the branch decision itself.

15. After generating, pass the JSON to \`generate-email-rcml-doc\` with \`{}\` as the theme value.
    Do NOT pass the output of \`generate-email-theme\` or \`brand-style-to-email-theme\` — the
    nested EmailTheme format causes mass validation failures. Fix any validation errors returned
    and call again until the document is valid.
`;

export function registerEmailRcmlGenerationGuideResource(server: McpServer): void {
  server.registerResource(
    'email-rcml-generation-guide',
    'email-rcml://generation-guide',
    {
      mimeType: 'text/markdown',
      description: 'Comprehensive RCML element reference, ProseMirror content format, attribute value formats, and common layout patterns for generating email RCML documents',
    },
    async () => ({
      contents: [{
        uri: 'email-rcml://generation-guide',
        mimeType: 'text/markdown',
        text: GENERATION_GUIDE,
      }],
    })
  );
}
