import type {VocabularyReview as Review} from '@/lib/types';

export default function VocabularyReview({review,meaning,partOfSpeech}:{review:Review;meaning:string;partOfSpeech?:string}){
 return <div className="word-review">
  {(review.kk||partOfSpeech)&&<p className="word-review-pronunciation">
   {review.kk&&<span>KK <span lang="en">[{review.kk}]</span></span>}
   {partOfSpeech&&<span>{partOfSpeech}</span>}
  </p>}
  <p lang="en">{review.definition}</p>
  <p><span className="word-review-label">例句</span> <span lang="en">{review.example}</span></p>
  <p className="word-review-meaning">{meaning}</p>
 </div>;
}
