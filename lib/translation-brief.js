'use strict';

const path = require('node:path');
const { atomicWrite, digest, readSource, resolveDraftScope, rootFor, runCli } = require('./editorial-memory');
const { inspectGuide, resolveTargetProfile } = require('./voice-profiles');

const LANGUAGE = /^[a-z]{2,8}(?:-[a-z0-9]{1,8}){0,4}$/;
const REGISTER = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const UNIT = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]{0,127}$/u;
const MAX_UNITS = 10000;
const CONTEXT_KINDS = ['terms', 'characters', 'memory'];
const SACRED_KEYS = [
  'translation_philosophy', 'canonical_alignment', 'preserve_source_terms',
  'transliteration_style', 'liturgical_preservation',
];

function readText(root, relative) {
  const input = readSource(root, relative);
  if (input && digest(input.text) !== input.digest) {
    throw new Error(`Expected UTF-8 at ${relative}.`);
  }
  return input;
}

function sourceDraft(root, file) {
  const draft = readText(root, file);
  if (!draft?.text.trim()) throw new Error(`Missing source draft at ${file}.`);
  return draft;
}

function targetDraft(root, language, unit) {
  return readText(root, `translation/${language}/drafts/${unit}-DRAFT.md`);
}

function draftId(file) {
  return path.basename(file).replace(/[-_.]DRAFT\.md$/i, '');
}

function checkUniqueDraftIds(units) {
  const folded = units.map(id => id.normalize('NFC').toLowerCase().normalize('NFC'));
  if (new Set(folded).size !== units.length) throw new Error('Case-folded duplicate draft ID.');
}

function resolveSources(root, units) {
  checkUniqueDraftIds(units);
  const inventory = resolveDraftScope(root);
  const numbered = inventory.units.flatMap(({ drafts }) => drafts);
  const entries = [...numbered, ...inventory.descriptive].map(file => {
    const id = draftId(file);
    if (!UNIT.test(id)) {
      throw new Error(`Unsupported draft ID in ${file}. Rename the draft to start with a letter or number. Use at most 128 characters, with letters, numbers, spaces, periods, underscores or hyphens.`);
    }
    return [id, file];
  });
  checkUniqueDraftIds(entries.map(([id]) => id));
  const byId = new Map(entries);
  if (units.length !== byId.size || units.some(unit => !byId.has(unit))) {
    throw new Error('Draft scope differs from the source draft inventory. Supply each exact draft ID.');
  }
  const order = numbered.map(draftId);
  const numberedIds = new Set(order);
  if (units.filter(unit => numberedIds.has(unit)).join('\0') !== order.join('\0')) {
    throw new Error('Numbered draft order differs from the source draft inventory.');
  }
  return byId;
}

function scopedExcerpts(context, language, register) {
  if (!context || typeof context !== 'object' || Array.isArray(context) ||
      Object.keys(context).some(kind => !CONTEXT_KINDS.includes(kind))) {
    throw new Error('Invalid translation context.');
  }
  return CONTEXT_KINDS.flatMap(kind => {
    const options = context[kind] ?? [];
    if (!Array.isArray(options) || options.some(entry =>
      typeof entry?.language !== 'string' || !LANGUAGE.test(entry.language) ||
      typeof entry.register !== 'string' || !REGISTER.test(entry.register) ||
      typeof entry.text !== 'string' || !entry.text.trim())) {
      throw new Error(`Invalid translation ${kind} excerpt.`);
    }
    const matching = options.filter(entry => entry.language === language && entry.register === register);
    return (kind === 'memory' ? matching.slice(0, 20) : matching).map(({ text }) => ({ kind, text }));
  });
}

function translationSettings(config, language, register) {
  const settings = {
    language, register,
    name_handling: config.translation?.name_handling ?? 'keep_original',
    measurement_system: config.translation?.measurement_system ?? 'source',
  };
  if (!['keep_original', 'transliterate', 'localize'].includes(settings.name_handling) ||
      !['source', 'localize'].includes(settings.measurement_system)) {
    throw new Error('Invalid translation settings.');
  }
  const constraints = require('../data/CONSTRAINTS.json');
  if (constraints.work_types[config.work_type]?.group === 'sacred') {
    settings.sacred_mode = { sacred_mode: true };
    for (const key of SACRED_KEYS) settings.sacred_mode[key] = config[key] ?? config.sacred?.[key];
  }
  return settings;
}

function receiptFor(scope, source, target) {
  const receipt = JSON.stringify({
    language: scope.language, register: scope.register, unit: scope.unit,
    profile: scope.profile, source: source.digest, target: target.digest,
  }) + '\n';
  const metadata = `translation/${scope.language}/metadata`;
  const name = `verified-${digest(receipt)}.json`;
  return { receipt, metadata, name, relative: `${metadata}/${name}` };
}

function wordTail(text, language) {
  const segments = new Intl.Segmenter(language, { granularity: 'word' }).segment(text);
  let words = 0;
  let start = 0;
  for (let cursor = text.length; cursor > 0;) {
    const { index, isWordLike } = segments.containing(cursor - 1);
    cursor = index;
    if (isWordLike) {
      if (words === 200) return text.slice(start);
      start = index;
      words += 1;
    }
  }
  return text;
}

function readPredecessor(root, scope, file, gaps) {
  const source = sourceDraft(root, file);
  const target = targetDraft(root, scope.language, scope.unit);
  if (!target) {
    gaps.push('predecessor-missing');
    return null;
  }
  const { receipt, relative } = receiptFor(scope, source, target);
  const stored = readText(root, relative);
  if (!stored) {
    gaps.push('predecessor-unverified');
    return { source, target };
  }
  if (stored.text !== receipt) throw new Error('Predecessor verification record changed.');
  return { source, target, tail: wordTail(target.text, scope.language) };
}

function renderPrompt(inputs, scope, gaps) {
  const sections = inputs.map((input, index) => {
    if (index === 0) return gaps.length ? `${input.text}\n[END ${input.kind}]` : input.text;
    if (input.kind === 'source') {
      return `CURRENT SOURCE ${input.unit}
${input.text}
END CURRENT SOURCE ${input.unit}`;
    }
    if (input.kind === 'predecessor-tail') {
      return `PREVIOUS TRANSLATION ${input.unit} (continuity only, exclude from output)
${input.text}
END PREVIOUS TRANSLATION ${input.unit}`;
    }
    return `[${input.kind}]
${input.text ?? JSON.stringify(input)}`;
  });
  sections.push(`Translate only CURRENT SOURCE ${scope.unit} into ${scope.language} (register ${scope.register}). ` +
    'Check every action, speaker and small detail against this unit. Keep its opening and ending. ' +
    'Include shared material only where this source contains it. Keep notes separate from prose.');
  if (gaps.length) sections.push(`Reported gaps include ${gaps.join(', ')}. Disclose them in your notes.`);
  return sections.join('\n\n');
}

function prepare(manuscript, input) {
  const root = rootFor(manuscript);
  const { language, register, unit, units, requireTargetProfile = false, context = {} } = input;
  if (typeof language !== 'string' || typeof register !== 'string' || typeof requireTargetProfile !== 'boolean') {
    throw new Error('Invalid target language or register.');
  }
  if (!Array.isArray(units) || units.length > MAX_UNITS || units.some(item => typeof item !== 'string' || !UNIT.test(item)) ||
      new Set(units).size !== units.length || !units.includes(unit)) {
    throw new Error('Invalid unit scope. Supply the ordered atomic draft IDs.');
  }
  const profile = resolveTargetProfile(root, `${language}/${register}`);
  if (profile && !profile.text.trim()) throw new Error('Approved target profile is empty.');
  if (!profile && requireTargetProfile) throw new Error(`Missing approved target profile for ${language}/${register}.`);
  const guide = readText(root, 'STYLE-GUIDE.md');
  if (inspectGuide(guide?.text).suggest === '/scr:profile-writer') throw new Error('A substantive source style guide is required.');
  const files = resolveSources(root, units);
  const source = sourceDraft(root, files.get(unit));
  const scope = { language, register, unit, profile: profile ? digest(profile.text) : null };
  const inputs = [];
  const gaps = [];
  if (profile) inputs.push({ kind: 'target-profile', text: profile.text });
  else gaps.push('target-profile-missing');
  inputs.push({ kind: 'source-guide', text: guide.text }, { kind: 'source', unit, text: source.text });
  inputs.push(...scopedExcerpts(context, language, register));
  const previous = units[units.indexOf(unit) - 1] ?? null;
  const predecessor = previous && readPredecessor(root, { ...scope, unit: previous }, files.get(previous), gaps);
  if (predecessor?.tail) inputs.push({ kind: 'predecessor-tail', unit: previous, text: predecessor.tail });
  const config = readText(root, 'config.json');
  inputs.push({ kind: 'settings', ...translationSettings(JSON.parse(config?.text ?? '{}'), language, register) });
  const outline = readText(root, 'OUTLINE.md');
  if (!outline) throw new Error('A source outline is required.');
  const glossary = readText(root, `translation/GLOSSARY-${language}.md`);
  const identity = digest(JSON.stringify([root, scope, units, requireTargetProfile, outline.digest, glossary?.digest,
    inputs, gaps, predecessor?.source.digest, predecessor?.target.digest]));
  return { identity, inputs, gaps, previous, scope, source, predecessor };
}

function comparable(text) {
  return text.normalize('NFC').trim().replace(/\s+/gu, ' ');
}

function checkCandidate(root, input) {
  const { identity, scope, source, predecessor } = prepare(root, input);
  if (input.identity !== identity) throw new Error('Translation brief changed. Prepare it again.');
  if (typeof input.target !== 'string' || !input.target.trim()) throw new Error('Expected the verified target prose.');
  if (predecessor) {
    const candidate = comparable(input.target);
    const fullCopy = candidate === comparable(predecessor.target.text);
    const repeatedSource = predecessor.tail !== undefined && comparable(source.text) === comparable(predecessor.source.text);
    const tail = predecessor.tail ?? wordTail(predecessor.target.text, scope.language);
    if (fullCopy ? !repeatedSource : candidate === comparable(tail)) {
      throw new Error(`Candidate for ${scope.unit} copies previous translation. Translate the current source again.`);
    }
  }
  return { identity, scope, source };
}

function record(manuscript, input) {
  const root = rootFor(manuscript);
  const { identity, scope, source } = checkCandidate(root, input);
  const target = targetDraft(root, scope.language, scope.unit);
  if (target?.text !== input.target) throw new Error('Saved translation differs from the verified target prose.');
  const { receipt, metadata, name, relative } = receiptFor(scope, source, target);
  const directory = path.join(root, metadata);
  const existing = readText(root, relative);
  if (existing && existing.text !== receipt) throw new Error('Existing translation verification record changed.');
  if (!existing) {
    atomicWrite(directory, name, receipt, () => {
      if (prepare(root, input).identity !== identity || targetDraft(root, scope.language, scope.unit)?.text !== input.target) {
        throw new Error('Translation inputs or saved prose changed during verification.');
      }
    });
  }
  return { unit: scope.unit, language: scope.language, register: scope.register, digest: target.digest };
}

runCli(new Map([
  ['prepare', (root, input) => {
    const { identity, inputs, gaps, previous, scope } = prepare(root, input);
    return { identity, inputs, gaps, previous, prompt: renderPrompt(inputs, scope, gaps) };
  }],
  ['check', (root, input) => {
    const { scope: { language, register, unit } } = checkCandidate(root, input);
    return { unit, language, register, digest: digest(input.target) };
  }],
  ['record', record],
]));
