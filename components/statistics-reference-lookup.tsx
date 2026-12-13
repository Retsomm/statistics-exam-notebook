'use client';

import {useRef,useState} from 'react';
import type {Exam,Question} from '@/lib/types';
import {statisticsReferenceTables,type Distribution} from '@/lib/statistics-reference-tables';
import ModalDialog from './modal-dialog';
import OfficialSourceLink from './official-source-link';

export default function StatisticsReferenceLookup({exam,question}:{exam:Exam;question:Question}){
 const [open,setOpen]=useState(false);
 const trigger=useRef<HTMLButtonElement>(null);
 const [selected,setSelected]=useState<Distribution>();
 const reference=statisticsReferenceTables(question.id);
 if(!reference)return null;

 const {tables,primary}=reference;
 const active=selected??primary??'normal';
 const table=tables[active];

 return <div className="statistics-reference">
  <button ref={trigger} className="btn" type="button" aria-haspopup="dialog" onClick={()=>{setSelected(undefined);setOpen(true);}}>
   {primary?`查表：${tables[primary].title}`:'查表：分配表'}
  </button>
  {open&&<ModalDialog
   className="statistics-reference-dialog"
   title={table.title}
   subtitle={table.description}
   closeLabel="關閉查表"
   onClose={()=>setOpen(false)}
   returnFocusRef={trigger}
   closeOnBackdrop
   footer={table.page?<OfficialSourceLink className="btn" exam={exam} question={question} kind="question" page={table.page}>
    查看考選部原卷附表（第 {table.page} 頁）
   </OfficialSourceLink>:null}
  >
   <label>
    選擇附表
    <select className="select" value={active} onChange={event=>{
     const value=event.currentTarget.value;
     if(value==='normal'||value==='studentT'||value==='chiSquare'||value==='f')setSelected(value);
    }}>
     <option value="normal">{tables.normal.title}</option>
     <option value="studentT">{tables.studentT.title}</option>
     <option value="chiSquare">{tables.chiSquare.title}</option>
     <option value="f">{tables.f.title}</option>
    </select>
   </label>
   <div key={active} className="question-table-wrap" role="region" aria-label={`${table.title}捲動區`} tabIndex={0}>
    <table className="question-table" aria-label={table.title}>
     <thead><tr>
      <th scope="col">{table.rowHeading}</th>
      {table.columns.map(column=><th key={column} scope="col">{column}</th>)}
     </tr></thead>
     <tbody>{table.rows.map(({label,values})=><tr key={label}>
      <th scope="row">{label}</th>
      {values.map((value,index)=><td key={table.columns[index]}>{value}</td>)}
     </tr>)}</tbody>
    </table>
   </div>
  </ModalDialog>}
 </div>;
}
