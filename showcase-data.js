// Video showcase data, read by main.js. Edit this file to add or rename clips; no other change is needed.
// Paths are relative to index.html.
window.SHOWCASE = {
  // "Human video -> robot in simulation": one 1920x540 human|sim pair per clip (assets/video/pairs/), poster next to it.
  sim: [
    {id: 'p0008', ds: 'TACO', title: 'Pour some from the cup into the bowl'},
    {id: 'p0017', ds: 'TACO', title: 'Pour some from the cup into the bowl'},
    {id: 'p0024e', ds: 'TACO', title: 'Empty the plate into the cup'},
    {id: 'p0028', ds: 'TACO', title: 'Take food out of the bowl with the spoon'},
    {id: 'p0105', ds: 'TACO', title: 'Put food into the other bowl with the bowl'},
    {id: 'p0106', ds: 'TACO', title: 'Dust the bowl with the brush'},
    {id: 'p0142b', ds: 'TACO', title: 'Scrape the plate with the knife'},
    {id: 'p0155', ds: 'TACO', title: 'Dust the bowl with the brush'},
    {id: 'p0177d', ds: 'TACO', title: 'Pour some from the plate into the other plate'},
    {id: 'p0180', ds: 'TACO', title: 'Smear the plate with the eraser', video: 'assets/video/pairs/p0180_sway.mp4', poster: 'assets/video/pairs/p0180_sway.jpg'},
    {id: 'p0263', ds: 'TACO', title: 'Pour some from the bowl into the other bowl'},
    {id: 'k0002', ds: 'OakInk2', title: 'Pour from the blue mug'},
    {id: 'k0004', ds: 'OakInk2', title: 'Place the alcohol burner under the beaker'},
    {id: 'k0009', ds: 'OakInk2', title: 'Move the whiteboard eraser'},
    {id: 'k0011', ds: 'OakInk2', title: 'Move the alcohol burner'},
    {id: 'k0016', ds: 'OakInk2', title: 'Pick up and move the tripod'},
    {id: 'k0021', ds: 'OakInk2', title: 'Move the tripod'},
    {id: 'k0026', ds: 'OakInk2', title: 'Move the blue cup'},
    {id: 'k0034', ds: 'OakInk2', title: 'Insert the pencil'}
  ],
  // Four self-recorded tasks with three views, followed by the five hardware
  // recordings from the OakInk2 and TACO tasks in Appendix E.
  robot: [
    {title: 'Pick up the block and place it in the box', ds: 'Self-recorded',
     human: 'assets/video/human/pick.mp4', humanPoster: 'assets/video/human/pick.jpg',
     sim: 'assets/video/sim/pick.mp4', simPoster: 'assets/video/sim/pick.jpg',
     real: 'assets/video/real/pick.mp4', realPoster: 'assets/video/real/pick.jpg'},
    {title: 'Pour from one cup into another', ds: 'Self-recorded',
     human: 'assets/video/human/pour.mp4', humanPoster: 'assets/video/human/pour.jpg',
     sim: 'assets/video/sim/pour.mp4', simPoster: 'assets/video/sim/pour.jpg',
     real: 'assets/video/real/pour.mp4', realPoster: 'assets/video/real/pour.jpg'},
    {title: 'Write on a whiteboard', ds: 'Self-recorded',
     human: 'assets/video/human/write.mp4', humanPoster: 'assets/video/human/write.jpg',
     sim: 'assets/video/sim/write.mp4', simPoster: 'assets/video/sim/write.jpg',
     real: 'assets/video/real/write.mp4', realPoster: 'assets/video/real/write.jpg'},
    {title: 'Erase the writing with an eraser', ds: 'Self-recorded',
     human: 'assets/video/human/erase.mp4', humanPoster: 'assets/video/human/erase.jpg',
     sim: 'assets/video/sim/erase.mp4', simPoster: 'assets/video/sim/erase.jpg',
     real: 'assets/video/real/erase.mp4', realPoster: 'assets/video/real/erase.jpg'},
    {title: 'Pick up a mug', ds: 'OakInk2 · k0002',
     real: 'assets/video/real/mug.mp4', realPoster: 'assets/video/real/mug.jpg'},
    {title: 'Pick up an alcohol lamp', ds: 'OakInk2 · k0011',
     real: 'assets/video/real/lamp.mp4', realPoster: 'assets/video/real/lamp.jpg'},
    {title: 'Sweep a surface with a brush', ds: 'TACO · p0106',
     real: 'assets/video/real/brush.mp4', realPoster: 'assets/video/real/brush.jpg'},
    {title: 'Tilt a plate', ds: 'TACO · p0024e',
     real: 'assets/video/real/plate.mp4', realPoster: 'assets/video/real/plate.jpg'},
    {title: 'Tilt a cup', ds: 'TACO · p0017',
     real: 'assets/video/real/cup.mp4', realPoster: 'assets/video/real/cup.jpg'}
  ]
};
