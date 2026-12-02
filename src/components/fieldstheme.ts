import {createTheme} from 'thememirror';
import {tags as t} from '@lezer/highlight';
import {EditorView} from '@codemirror/view';

// Author: Gil Sunshine
const fieldsTheme = createTheme({
	variant: 'dark',
	settings: {
		background: '#141414',
		foreground: '#cdff70',
		caret: 'rgb(217, 255, 0)',
		selection: 'rgba(164, 139, 255, 0.45)',
		lineHighlight: 'rgba(255, 255, 255, 0.04)',
		gutterBackground: '#141414',
		gutterForeground: '#555555',
	},
	styles: [
		{
			tag: t.comment,
			color: '#AEAEAE',
		},
		{
			tag: [t.string, t.special(t.brace), t.regexp],
			color: '#8DFF8E',
		},
		{
			tag: [
				t.className,
				t.definition(t.propertyName),
				t.function(t.variableName),
				t.function(t.definition(t.variableName)),
				t.definition(t.typeName),
			],
			color: '#A3EBFF',
		},
		{
			tag: [t.number, t.bool, t.null],
			color: '#52a8ff',
		},
		{
			tag: [t.keyword, t.operator],
			color: '#2cd1f2',
		},
		{
			tag: [t.definitionKeyword, t.modifier],
			color: 'rgb(217, 255, 0)',
		},
		{
			tag: [t.variableName, t.self],
			color: '#ec74dc',
		},
		{
			tag: [t.angleBracket, t.tagName, t.typeName, t.propertyName],
			color: 'rgb(0, 255, 221)',
		},
		{
			tag: t.derefOperator,
			color: 'rgb(217, 255, 0)',
		},
		{
			tag: t.attributeName,
			color:'rgb(217, 255, 0)',
		},
	],
});

// Editor chrome, matching the Agent / Controls panels: 13px mono, thin
// #333 dividers, dark tooltips with a 1px border.
const fieldsChrome = EditorView.theme(
	{
		'&': {
			fontFamily: '"Fragment Mono", monospace',
			fontSize: '13px',
		},
		'.cm-scroller': {
			fontFamily: 'inherit',
			lineHeight: '1.6',
		},
		'.cm-content': {
			padding: '10px 0 40px',
		},
		'.cm-gutters': {
			borderRight: '1px solid #262626',
		},
		'.cm-lineNumbers .cm-gutterElement': {
			padding: '0 10px 0 14px',
		},
		'.cm-activeLineGutter': {
			backgroundColor: 'transparent',
			color: '#bbbbbb',
		},
		'&.cm-focused': {
			outline: 'none',
		},
		'.cm-tooltip': {
			backgroundColor: 'rgba(20, 20, 20, 0.97)',
			color: '#eeeeee',
			border: '1px solid #444',
			borderRadius: '6px',
			boxShadow: '0 4px 16px rgba(0, 0, 0, 0.4)',
			fontSize: '12px',
			overflow: 'hidden',
		},
		'.cm-tooltip-lint': {
			maxWidth: '420px',
		},
		'.cm-diagnostic': {
			padding: '6px 10px',
		},
		'.cm-diagnostic-error': {
			borderLeft: '3px solid #ff6b6b',
		},
		'.cm-lintRange-error': {
			backgroundImage: 'none',
			textDecoration: 'underline wavy #ff6b6b',
			textUnderlineOffset: '3px',
		},
		'.cm-tooltip-autocomplete > ul > li': {
			padding: '2px 10px',
		},
		'.cm-tooltip-autocomplete > ul > li[aria-selected]': {
			backgroundColor: 'rgb(217, 255, 0)',
			color: '#000',
		},
		'.cm-completionDetail': {
			color: '#888',
			fontStyle: 'normal',
			marginLeft: '8px',
		},
		'.cm-tooltip-autocomplete > ul > li[aria-selected] .cm-completionDetail': {
			color: '#3a3a3a',
		},
		'.cm-tooltip.cm-completionInfo': {
			padding: '6px 10px',
			maxWidth: '320px',
		},
		'.cm-panels': {
			backgroundColor: '#141414',
			color: '#eeeeee',
		},
		'.cm-panels.cm-panels-bottom': {
			borderTop: '1px solid #333',
		},
		'.cm-searchMatch': {
			backgroundColor: 'rgba(217, 255, 0, 0.2)',
		},
	},
	{dark: true},
);

export default [fieldsTheme, fieldsChrome];