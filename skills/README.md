# Built-in skills

Every skill in this folder is loaded into Forge automatically when it starts.
Use it for skills you want available on every install.

Add a skill:
- A folder with a `SKILL.md` inside (e.g. `skills/my-style/SKILL.md`), or a single `.md` file (e.g. `skills/my-style.md`).
- Optional frontmatter at the top:

```
---
name: my-style
description: One line describing what this skill does
default: true      # switch it on for new sites
---
```

You can add files straight on GitHub (**Add file → Upload files** or **Create new file** inside `skills/`).
Render redeploys automatically and the skill shows up under **✦ Design skills**.

You can also import skills from any GitHub link inside the app, without touching this folder (**✦ Design skills → Import**).
