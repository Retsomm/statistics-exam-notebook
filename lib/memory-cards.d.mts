import type {VocabularyReview} from './types';

export type MemoryCardEntry={term:string;meaning:string;partOfSpeech?:string;review?:VocabularyReview};
export type MemoryCard={id:string;noteId:string;subjectIndex:number;group:string;chapter:string;sourceTitle:string;term:string;front:string;back:string;entries:MemoryCardEntry[];english:boolean};
export function memoryCardId(noteId:string,term:string):string;
export function validMemoryCardId(id:unknown):boolean;
export function buildMemoryCards(notes:{id:string;subjectIndex:number;group:string;chapter?:string;title:string;track?:string;points:{term:string;detail:string}[]}[]):MemoryCard[];
export function memoryCardSearchText(card:MemoryCard):string;
