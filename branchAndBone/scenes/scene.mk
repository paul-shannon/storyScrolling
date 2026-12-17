# scenes/scene.mk -- shared by every scene's makefile. In a scene folder:
#   make            build this scene's media (if it builds any) from source/
#   make preview    build this scene alone as a page, in preview/<scene>/ at the top of the site folder
#   make clean      delete the media this scene builds (MEDIA), so the next make rebuilds them
# A scene that builds media lists them in MEDIA *before* `include ../scene.mk`, then gives the rules;
# its own assembly scripts go in utils/, its raw inputs in source/.

ROOT  := ../..
SCENE := $(notdir $(CURDIR))
PORT  ?= 4441

default:
	@echo venv
	@echo media
	@echo media-clean
	@echo build
	@echo view
#	@echo preview

.PHONY: media preview media-clean
media: media-clean $(MEDIA)

venv:
	@echo source /Users/paul/github/slexil2/py3119slexil/bin/activate

#preview: media
#	cd $(ROOT) && python3 build.py site.yaml --scene $(SCENE)
#	@echo "view it at http://localhost:$(PORT)/preview/$(SCENE)/   (start the server with: make -C $(ROOT) server)"

build:
	cd $(ROOT) && python3 build.py site.yaml --scene $(SCENE)


view: 
	open http://localhost:$(PORT)/preview/$(SCENE)/

media-clean:
	rm -f $(MEDIA)
