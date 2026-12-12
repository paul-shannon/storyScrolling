# Branch and Bone

A scrolling story built from separately developed scenes.

```
site.yaml              the pages: tabs (stories) and background (deep-dive) pages
story.yaml             a story: title, then its scenes in order, by folder name
backstory.yaml           (comment a line out to drop a scene; it stays in scenes/ as a draft)
scenes/<id>/           one scene each
  scene.yaml             layout, media, steps (paths relative to this folder)
  text/  media/          its words and its pictures / videos
  source/                raw inputs, for scenes whose media are built
  utils/                 the scripts that assemble this scene's media from source/
  makefile               make = build media from source/;  make preview = this scene alone
scenes/scene.mk        the shared part of every scene's makefile
background/            deep-dive pages, reached by a scene's  more:  link
engine/                template.html.j2, story.css, story.js, *-scene.js
stage/                 shared molecule library (stage/*.js, stage/pdb/) used by several scenes
tools/                 media scripts not tied to one scene (make-loop.sh, makeShortLoop.sh, ...)
build.py               builds the site into site/ (pages + engine + only the media they use)
unsorted/              text, media and old files no scene or page uses (kept, out of the way)
```

Typical work:

```sh
make server                 # once: http://localhost:4441
make preview SCENE=ps2      # work on one scene: http://localhost:4441/preview/ps2/
make new-scene NAME=fungi   # start a new one
make all                    # build changed media, then the whole site: http://localhost:4441/site/
make publish                # copy site/ to pshannon.net
```

A story can also change a setting for one appearance of a scene: `- {scene: ps2, mode: scroll}`.
Inside a scene, a path is looked up in the scene's folder first and then in this folder, so a scene can use
its own `media/x.jpg` and the shared `stage/pdb/1s5l.pdb` alike. `site/` and `preview/` are rebuilt from
scratch each time and are not kept in git.
