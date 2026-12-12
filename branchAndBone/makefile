# Branch and Bone. Scenes live in scenes/<id>/ (scene.yaml, text/, media/, source/, makefile);
# story.yaml and backstory.yaml list the scenes in order. The built site goes to site/.
#   make all                 build every scene's media, then the site
#   make media               build every scene's media (only what is out of date; needs ffmpeg for video scenes)
#   make build               build the site into site/
#   make preview SCENE=ps2   one scene alone, in preview/ps2/   (or: cd scenes/ps2; make preview)
#   make new-scene NAME=x    start scenes/x/ with an empty scene.yaml, text/, media/ and makefile
#   make server              serve this folder at http://localhost:4441 (site/ and preview/ both)
#   make view-local          open the built site;  make publish  copies site/ to the web server

PORT = 4441
DEST = paulshannnon@pshannon.net:public_html/pshannon.net/story/

default:
	@sed -n '3,9p' makefile

all: media build

media:
	@for d in scenes/*/; do [ -f $$d/makefile ] && $(MAKE) -s --no-print-directory -C $$d media || exit 1; done

build:
	python3 build.py site.yaml

preview:
	@[ -n "$(SCENE)" ] || { echo "usage: make preview SCENE=<folder in scenes/>"; exit 1; }
	$(MAKE) --no-print-directory -C scenes/$(SCENE) preview

new-scene:
	@[ -n "$(NAME)" ] || { echo "usage: make new-scene NAME=<id>"; exit 1; }
	@[ ! -e scenes/$(NAME) ] || { echo "scenes/$(NAME) already exists"; exit 1; }
	mkdir -p scenes/$(NAME)/text scenes/$(NAME)/media
	printf 'layout: reading\nsteps:\n  - text: text/$(NAME).md\n' > scenes/$(NAME)/scene.yaml
	printf '# $(NAME)\n\nThe text of this scene.\n' > scenes/$(NAME)/text/$(NAME).md
	printf '# $(NAME): no media to build; `make preview` shows this scene alone\ninclude ../scene.mk\n' > scenes/$(NAME)/makefile
	@echo "made scenes/$(NAME)/. Add '  - $(NAME)' to story.yaml where it belongs; try it with: make preview SCENE=$(NAME)"

venv:
	@echo source /Users/paul/github/slexil2/py3119slexil/bin/activate

server:
	python3 -m http.server $(PORT) &

pid:
	lsof -i -n -P | grep $(PORT)

view-local:
	open http://localhost:$(PORT)/site/

view-remote:
	open https://pshannon.net/story

publish: build
	rsync -a --exclude .built-by-build.py site/ $(DEST)

clean:
	rm -rf site preview

.PHONY: default all media build preview new-scene venv server pid view-local view-remote publish clean
