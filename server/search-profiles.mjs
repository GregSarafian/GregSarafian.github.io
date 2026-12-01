import {SEARCH_SOURCES} from './search-sources.mjs';
const shared={minBaths:1,moveInStart:'2027-01-01',moveInEnd:'2027-02-28',stayMonths:3};
export const searchProfiles={
 'San Diego':{...shared,city:'San Diego',key:'coastal-sd',name:'Coastal San Diego furnished rentals',neighborhoods:['Mission Beach','Pacific Beach','Bird Rock','La Jolla','Del Mar','Solana Beach','Cardiff by the Sea','Encinitas','Leucadia','Carlsbad'],monthlyPerBedroom:2000,studioCap:2000,sources:SEARCH_SOURCES.slice(0,8).map(s=>s.domain),furnished:true,petsRequired:true},
 Austin:{...shared,city:'Austin',key:'austin',name:'Austin near Lady Bird Lake',neighborhoods:['Downtown','Rainey Street','East Cesar Chavez','Holly','Riverside','South River City','Bouldin Creek','Zilker','Barton Hills','Old West Austin'],monthlyPerBedroom:1500,studioCap:1500,maxBeds:2,maxLakeMiles:2,allowUnknownFurnishings:true,maxLeaseMonths:12,sources:['zillow.com','apartments.com','realtor.com','hotpads.com','craigslist.org','facebook.com'],furnished:false,petsRequired:false}
};
export const searchProfile=searchProfiles['San Diego'];
export function profileFor(city='San Diego'){const profile=searchProfiles[city];if(!profile)throw new Error('No Auto Scan profile for this city.');return profile;}
