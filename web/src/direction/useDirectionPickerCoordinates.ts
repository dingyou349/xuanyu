import {useState} from 'react';

export type DirectionPickerCoordinates={latitude:number;longitude:number};

// The reference form's picker writes hidden GPS fields without triggering
// onFieldsChange. A later form edit commits those fields; submitting first
// causes the controlled form to restore the previously committed GPS fields.
export function useDirectionPickerCoordinates(initial:DirectionPickerCoordinates){
 const [coordinates,setCoordinates]=useState(initial);
 const [pending,setPending]=useState<DirectionPickerCoordinates|null>(null);
 const stage=(value:DirectionPickerCoordinates)=>setPending(value);
 const commit=()=>{if(pending){setCoordinates(pending);setPending(null);}};
 const discard=()=>setPending(null);
 const reset=(value:DirectionPickerCoordinates)=>{setCoordinates(value);setPending(null);};
 return {coordinates,pending,stage,commit,discard,reset};
}
