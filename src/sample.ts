import {ui} from './i18n/studio';
import type { Document, Values } from '../engine/content';

export const sample: Values = {
  title: ui("Pear picking starts Saturday."),
  intro: ui("Bring a basket and follow the signs to the pear trees. We weigh your fruit at the gate."),
  button: ui("How to check for ripeness"),
  destination: '#harvest',
  photo: '/assets/orchard.webp',
  alt: ui("Green pears and leaves on dark linen"),
  journal: ui("What a ripe pear looks like"),
  detail: ui("Start at the stem. If the flesh gives a little under your thumb, the pear is ready to cut."),
};

export const sampleDoc: Document = {
  id: 'home', label: ui("Homepage"), file: 'content/home.json', fields: [
    { id: 'title', path: '/title', label: ui("Headline"), kind: 'text' },
    { id: 'intro', path: '/intro', label: ui("Introduction"), kind: 'paragraph' },
    { id: 'button', path: '/button', label: ui("Link text"), kind: 'text' },
    { id: 'destination', path: '/destination', label: ui("Link destination"), kind: 'link' },
    { id: 'photo', path: '/photo', label: ui("Orchard photo URL"), kind: 'image' },
    { id: 'journal', path: '/journal', label: ui("Journal title"), kind: 'text' },
    { id: 'detail', path: '/detail', label: ui("Journal text"), kind: 'paragraph' },
  ],
};
