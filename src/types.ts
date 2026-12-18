export type Category = 'Work'|'Learning'|'Personal'|'Family'|'Health'|'Finance'|'Other';
export type Priority = 'High'|'Medium'|'Low';
export type Task = { id:string; title:string; category:Category; priority:Priority; dueAt:string; completed:boolean; notes:string; repeat:'Never'|'Daily'|'Weekly'; createdAt:string };
