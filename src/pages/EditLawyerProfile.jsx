import { useEffect, useState } from 'react'
import { supabase } from '../services/supabaseClient'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { areaOptions } from '../data/specializations'
import { useLanguage } from '../contexts/LanguageContext'
import { useTranslation } from '../hooks/useTranslation'
import StatusMessage from '../components/common/StatusMessage'
import WeeklyHours from '../components/booking/WeeklyHours'
import DaysOff from '../components/booking/DaysOff'
import SlotPicker from '../components/booking/SlotPicker'
import { useQueryClient } from '@tanstack/react-query'
import { getBookings } from '../services/bookingService'
import { hoursProblem, outsideHours } from '../utils/availability'
import { PAYABLE } from '../utils/money'

const EditLawyerProfile = () => {

const { t } = useTranslation()
const { language } = useLanguage()
const { user:me, refreshAccount } = useAuth()
const queryClient = useQueryClient()

const [loading,setLoading] = useState(false)
// loading, ready or failed
const [profileState,setProfileState] = useState('loading')
// saved, or the translation key of what went wrong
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
const [minutes,setMinutes] = useState('') // empty: no fixed length
const [saved,setSaved] = useState(null) // the hours clients see now
const [outside,setOutside] = useState([])
const [preview,setPreview] = useState({ date:'', time:'' })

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
setAvailability(data.availability || {})
setSaved(data.availability || {})
setMinutes(data.consultation_minutes ?? '')
setProfileState('ready')

}


/* ================= SAVE PROFILE ================= */

const handleSave = async ()=>{

setSaveResult(null)
setOutside([])

const problem = hoursProblem(availability, minutes)
if(problem){
setSaveResult(problem)
return
}
// A fee nobody can pay online would only lead to refused bookings.
if(Number(fee) > 0 && (Number(fee) < PAYABLE.min || Number(fee) > PAYABLE.max || !/^\d+(\.\d{1,2})?$/.test(String(fee)))){
setSaveResult('feeRange')
return
}

setLoading(true)

const { data:userData } = await supabase.auth.getUser()
const user = userData?.user

if(!user){
setSaveResult('saveFailed')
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
availability:availability,
consultation_minutes:minutes === '' ? null : Number(minutes)

})
.eq("id",user.id)
.select("id")

setLoading(false)

// An update that matches no row is not reported as an error.
if(error || data.length === 0){

console.error(error)
setSaveResult({ slots_overlap:'slotsOverlap', slots_unreadable:'slotsUnreadable' }[error?.message] || 'saveFailed')

}else{

setSaveResult('saved')
// A changed name or bar number may need a new review.
refreshAccount()
setSaved(availability)
queryClient.invalidateQueries({ queryKey:['slots', me.id] })

// Bookings outside the new hours stay. Say which, so that nobody is surprised.
try{
const lists = await Promise.all(['pending','awaiting_payment','upcoming'].map(view=>getBookings({ view, size:100 })))
setOutside(outsideHours(lists.flatMap(l=>l.rows), availability))
}catch(err){
console.error(err) // only a hint
}

}

}



/* ================= UI ================= */

return (

<div className="min-h-screen bg-gray-100 p-6 md:p-10">

<div className="max-w-4xl mx-auto bg-white p-6 rounded-lg shadow">

<div className="flex justify-between mb-6">

<h1 className="text-2xl font-bold">
{t('editLawyerProfile')}
</h1>

<Link to="/dashboard">
<button className="px-4 py-2 bg-gray-600 text-white rounded">
{t('backToDashboard')}
</button>
</Link>

</div>


{profileState === 'loading' && <p className="text-gray-500">{t('loadingText')}</p>}

{profileState === 'failed' && (
<StatusMessage onRetry={fetchProfile}>{t('loadFailed')}</StatusMessage>
)}

{profileState === 'ready' && (
<>

{/* BASIC INFORMATION */}

<h2 className="text-xl font-semibold mb-4">
{t('basicInformation')}
</h2>


<div className="grid md:grid-cols-2 gap-4 mb-6">

<div>
<label className="font-semibold">{t('firstName')}</label>
<input
value={firstName}
onChange={(e)=>setFirstName(e.target.value)}
className="w-full border p-2 rounded mt-2"
/>
</div>

<div>
<label className="font-semibold">{t('lastName')}</label>
<input
value={lastName}
onChange={(e)=>setLastName(e.target.value)}
className="w-full border p-2 rounded mt-2"
/>
</div>

</div>


<div className="grid md:grid-cols-2 gap-4 mb-6">

<div>
<label className="font-semibold">{t('phoneNumber')}</label>
<input
value={phone}
onChange={(e)=>setPhone(e.target.value)}
className="w-full border p-2 rounded mt-2"
/>
</div>

<div>
<label className="font-semibold">{t('barNumber')}</label>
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
{/* A stored value that is not on today's list stays as it is. */}
{areaOptions(specialization, language).map(([value,label])=>(
<option key={value} value={value}>{label}</option>
))}
</select>
</div>

<div>

<label className="font-semibold">{t('experienceYears')}</label>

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
{t('consultationFee')} (BDT)
</label>

<input
type="number"
value={fee}
min={PAYABLE.min}
max={PAYABLE.max}
step="0.01"
aria-describedby="fee-help"
onChange={(e)=>setFee(e.target.value)}
className="w-full border p-2 rounded mt-2"
/>
<p id="fee-help" className="text-xs text-gray-600 mt-1">{t("feeRange")}</p>

</div>



{/* ABOUT */}

<div className="mb-6">

<label className="font-semibold">
{t('about')}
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
{t('expertiseList')}
</label>

<input
value={expertise}
onChange={(e)=>setExpertise(e.target.value)}
className="w-full border p-2 rounded mt-2"
/>

</div>



{/* AVAILABILITY */}

<div className="mb-6">

<h2 className="font-semibold text-lg">{t('availability')}</h2>
<p className="text-sm text-gray-600 mb-3">{t('availabilityHelp')}</p>

<label htmlFor="consultation-minutes" className="font-semibold">{t('consultationLength')}</label>
<input
id="consultation-minutes"
type="number"
min="5"
max="720"
value={minutes}
onChange={(e)=>setMinutes(e.target.value)}
className="w-full border p-2 rounded mt-2"
/>
<p className="text-sm text-gray-600 mt-1">{t('consultationLengthHelp')}</p>

<WeeklyHours availability={availability} onChange={setAvailability} />

</div>



{saveResult && saveResult !== 'saved' && <StatusMessage className="mb-4">{t(saveResult)}</StatusMessage>}
{saveResult === 'saved' && <StatusMessage type="success" className="mb-4">{t('profileSaved')}</StatusMessage>}
{outside.length > 0 && (
<StatusMessage type="info" className="mb-4">
{t('affectedWeekly')}
<ul className="list-disc pl-5 mt-1">
{outside.map(b=><li key={b.booking_id}>{b.booking_date}, {b.booking_time} · {b.ref}</li>)}
</ul>
</StatusMessage>
)}

<button
onClick={handleSave}
disabled={loading}
className="w-full bg-blue-600 text-white py-3 rounded-lg text-lg hover:bg-blue-700"
>

{loading ? t('saving') : t('saveProfile')}

</button>

<DaysOff />

<p className="mt-10 border-t pt-6"><Link to="/account/delete" className="text-red-700 underline">{t('deleteAccount')}</Link></p>

<section aria-labelledby="preview-day" className="mt-10 border-t pt-6">
<h2 id="preview-day" className="font-semibold text-lg">{t('previewDay')}</h2>
<p className="text-sm text-gray-600 mb-4">{t('previewHelp')}</p>
<SlotPicker id="preview-date" lawyerId={me.id} availability={saved} value={preview} onChange={setPreview} preview />
</section>

</>
)}


</div>

</div>

)

}

export default EditLawyerProfile
