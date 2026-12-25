// Which of an owner's recorded names is shown. The register keeps one name per person and lists the others beside it (owner_aliases: other name -> kept name).
// A ruling can choose another of them for the screen. The person, their seasons and their titles are the same either way.
/** Rulings that choose the other recorded name, by the surname in the ruling's own title: DR-OWNERALIAS-MURRAY-01. */
const OTHER_NAME=Object.freeze(['MURRAY']);
export function shownOwnerName(name,aliases){
 if(!OTHER_NAME.includes(name.split(' ').at(-1).toUpperCase()))return name;
 const other=Object.keys(aliases).filter(k=>aliases[k]===name);if(other.length!==1)throw Error('Owner names refused: a ruling picks another recorded name, and the register has '+other.length);
 return other[0];
}
