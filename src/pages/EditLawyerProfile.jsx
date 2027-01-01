import { useEffect, useState } from 'react'
import { supabase } from '../services/supabaseClient'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { SPECIALIZATIONS } from '../utils/accountRules'
import { useTranslation } from '../hooks/useTranslation'
import StatusMessage from '../components/common/StatusMessage'

const EditLawyerProfile = () => {

const { t } = useTranslation()
const { refreshAccount } = useAuth()

const [loading,setLoading] = useState(false)
// loading, ready or failed
const [profileState,setProfileState] = useState('loading')
// saved or failed
const [saveResult,setSaveResult] = useState(null)

const [firstName,setFirstName] = useState('')
const [lastName,setLastName] = useState('')
const [phone,setPhone] = useState('')
const [barNumber,setBarNumber] = useState('')
const [specialization,setSpecialization] = useState('')
const [yearsExp,setYearsExp] = useState('')

const [fee,setFee] = useState('')
const [about,setAbout] = useState('')
const [expertise,setExpertise] = useState('')
const [availability,setAvailability] = useState({})

const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']

const timeSlots = [
'9:00 AM',
'10:00 AM',
'11:00 AM',
'12:00 PM',
'1:00 PM',
'2:00 PM',
'3:00 PM',
'4:00 PM'
]

const defaultAvailability = {
Sunday:[],
Monday:[],
Tuesday:[],
Wednesday:[],
Thursday:[],
Friday:[],
Saturday:[]
}


/* ================= FETCH PROFILE ================= */

useEffect(()=>{
fetchProfile()
},[])


const fetchProfile = async ()=>{

setProfileState('loading')

const { data:userData } = await supabase.auth.getUser()
const user = userData?.user

if(!user){
setProfileState('failed')
return
}

const { data, error } = await supabase
.rpc("my_lawyer_profile")
.maybeSingle()

if(error){
console.error(error)
setProfileState('failed')
return
}

if(!data){
setProfileState('failed')
return
}

setFirstName(data.first_name || '')
setLastName(data.last_name || '')
setPhone(data.phone || '')
setBarNumber(data.bar_number || '')
setSpecialization(data.specialization || '')
setYearsExp(data.experience || '')

setFee(data.consultation_fee || '')
setAbout(data.about || '')
setExpertise(data.expertise ? data.expertise.join(', ') : '')
setAvailability(data.availability || defaultAvailability)
setProfileState('ready')

}


/* ================= TOGGLE SLOT ================= */

const toggleSlot = (day,time)=>{

setAvailability(prev=>{

const daySlots = prev[day] || []

if(daySlots.includes(time)){

return {
...prev,
[day]:daySlots.filter(t=>t!==time)
}

}else{

return {
...prev,
[day]:[...daySlots,time]
}

}

})

}


/* ================= SAVE PROFILE ================= */

const handleSave = async ()=>{

setLoading(true)
setSaveResult(null)

const { data:userData } = await supabase.auth.getUser()
const user = userData?.user

if(!user){
setSaveResult('failed')
setLoading(false)
return
}

const expertiseArray = expertise
.split(',')
.map(e=>e.trim())
.filter(e=>e!=='')

const { data, error } = await supabase
.from("lawyers")
.update({

first_name:firstName,
last_name:lastName,
phone:phone,
bar_number:barNumber,
specialization:specialization,
experience:String(yearsExp).trim(), // empty stays empty: 0 years would be made up

consultation_fee:Number(fee) > 0 ? Number(fee) : null, // no fee yet is not a fee of 0
about:about,
expertise:expertiseArray,
availability:availability

})
.eq("id",user.id)
.select("id")

setLoading(false)

// An update that matches no row is not reported as an error.
if(error || data.length === 0){

console.error(error)
setSaveResult('failed')

}else{

setSaveResult('saved')
// A changed name or bar number may need a new review.
refreshAccount()

}

}



/* ================= UI ================= */

return (

<div className="min-h-screen bg-gray-100 p-6 md:p-10">

<div className="max-w-4xl mx-auto bg-white p-6 rounded-lg shadow">

<div className="flex justify-between mb-6">

<h1 className="text-2xl font-bold">
Edit Lawyer Profile
</h1>

<Link to="/dashboard">
<button className="px-4 py-2 bg-gray-600 text-white rounded">
Back Dashboard
</button>
</Link>

</div>


{profileState === 'loading' && <p className="text-gray-500">Loading profile...</p>}

{profileState === 'failed' && (
<StatusMessage onRetry={fetchProfile}>{t('loadFailed')}</StatusMessage>
)}

{profileState === 'ready' && (
<>

{/* BASIC INFORMATION */}

<h2 className="text-xl font-semibold mb-4">
Basic Information
</h2>


<div className="grid md:grid-cols-2 gap-4 mb-6">

<div>
<label className="font-semibold">First Name</label>
<input
value={firstName}
onChange={(e)=>setFirstName(e.target.value)}
className="w-full border p-2 rounded mt-2"
/>
</div>

<div>
<label className="font-semibold">Last Name</label>
<input
value={lastName}
onChange={(e)=>setLastName(e.target.value)}
className="w-full border p-2 rounded mt-2"
/>
</div>

</div>


<div className="grid md:grid-cols-2 gap-4 mb-6">

<div>
<label className="font-semibold">Phone Number</label>
<input
value={phone}
onChange={(e)=>setPhone(e.target.value)}
className="w-full border p-2 rounded mt-2"
/>
</div>

<div>
<label className="font-semibold">Bar Number</label>
<input
value={barNumber}
onChange={(e)=>setBarNumber(e.target.value)}
className="w-full border p-2 rounded mt-2"
/>
</div>

</div>


<div className="grid md:grid-cols-2 gap-4 mb-6">

<div>
<label htmlFor="specialization" className="font-semibold">{t("specialization")}</label>
<select
id="specialization"
value={specialization}
onChange={(e)=>setSpecialization(e.target.value)}
className="w-full border p-2 rounded mt-2"
>
<option value="">{t("selectSpecialization")}</option>
{/* Keep a stored value that is not on today's list. */}
{[...new Set([...SPECIALIZATIONS, specialization])].filter(Boolean).map(s=>(
<option key={s} value={s}>{s}</option>
))}
</select>
</div>

<div>

<label className="font-semibold">Years of Experience</label>

<input
type="number"
value={yearsExp}
onChange={(e)=>setYearsExp(e.target.value)}
className="w-full border p-2 rounded mt-2"
/>

</div>

</div>



{/* CONSULTATION FEE */}

<div className="mb-6">

<label className="font-semibold">
Consultation Fee (BDT)
</label>

<input
type="number"
value={fee}
onChange={(e)=>setFee(e.target.value)}
className="w-full border p-2 rounded mt-2"
/>

</div>



{/* ABOUT */}

<div className="mb-6">

<label className="font-semibold">
About
</label>

<textarea
value={about}
onChange={(e)=>setAbout(e.target.value)}
className="w-full border p-2 rounded mt-2 h-28"
/>

</div>



{/* EXPERTISE */}

<div className="mb-6">

<label className="font-semibold">
Expertise (comma separated)
</label>

<input
value={expertise}
onChange={(e)=>setExpertise(e.target.value)}
className="w-full border p-2 rounded mt-2"
/>

</div>



{/* AVAILABILITY */}

<div className="mb-6">

<label className="font-semibold text-lg">
Availability (9AM–4PM)
</label>

{days.map(day=>(

<div key={day} className="mt-4">

<h3 className="font-bold mb-2">{day}</h3>

<div className="flex flex-wrap gap-2">

{timeSlots.map(time=>{

const active = availability[day]?.includes(time)

return (

<button
key={time}
type="button"
onClick={()=>toggleSlot(day,time)}
className={`px-3 py-1 rounded border
${active ? 'bg-green-600 text-white':'bg-gray-200'}`}
>

{time}

</button>

)

})}

</div>

</div>

))}

</div>



{saveResult === 'failed' && <StatusMessage className="mb-4">{t('saveFailed')}</StatusMessage>}
{saveResult === 'saved' && <StatusMessage type="success" className="mb-4">{t('profileSaved')}</StatusMessage>}

<button
onClick={handleSave}
disabled={loading}
className="w-full bg-blue-600 text-white py-3 rounded-lg text-lg hover:bg-blue-700"
>

{loading ? "Saving..." : "Save Profile"}

</button>

</>
)}


</div>

</div>

)

}

export default EditLawyerProfile
