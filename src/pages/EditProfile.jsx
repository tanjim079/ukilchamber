import { useCallback, useState, useEffect } from "react";
import { supabase } from "../services/supabaseClient";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from 'lucide-react';
import { useAuth } from "../contexts/AuthContext";
import { useTranslation } from "../hooks/useTranslation";
import StatusMessage from "../components/common/StatusMessage";

const EditProfile = () => {

const navigate = useNavigate();
const { user } = useAuth()
const userId = user.id
const { t } = useTranslation()

const [form,setForm] = useState({
first_name:"",
last_name:"",
phone:"",
location:"",
city:"",
postcode:""
})

const [loading,setLoading] = useState(false)
// loading, ready or failed
const [profileState,setProfileState] = useState("loading")
const [saveError,setSaveError] = useState(false)

const loadProfile = useCallback(async ()=>{

setProfileState("loading")

const { data, error } = await supabase
.from("clients")
.select("*")
.eq("id",userId)
.maybeSingle()

if(error){

console.error(error)
setProfileState("failed")
return

}

if(data){

setForm({
first_name:data.first_name || "",
last_name:data.last_name || "",
phone:data.phone || "",
location:data.location || "",
city:data.city || "",
postcode:data.postcode || ""
})

}

setProfileState("ready")

},[userId])

useEffect(()=>{

loadProfile()

},[loadProfile])


function handleChange(e){

setForm({
...form,
[e.target.name]:e.target.value
})

}


async function handleSubmit(e){

e.preventDefault()

try{

setLoading(true)
setSaveError(false)

const { data, error } = await supabase
.from("clients")
.update({

first_name:form.first_name,
last_name:form.last_name,
phone:form.phone,
location:form.location,
city:form.city,
postcode:form.postcode

})
.eq("id",userId)
.select("id")

if(error) throw error

// An update that matches no row is not reported as an error.
if(data.length === 0) throw new Error("No profile was updated")

navigate("/profile")

}catch(err){

console.error(err)
setSaveError(true)

}finally{

setLoading(false)

}

}


return(

<div className="max-w-xl mx-auto p-6">

<div className="flex items-center gap-4 mb-6">
<button
onClick={() => navigate("/profile")}
className="p-2 bg-gray-100 rounded-full hover:bg-gray-200 transition text-gray-700"
title="Go Back"
>
<ArrowLeft className="w-5 h-5"/>
</button>

<h1 className="text-2xl font-bold">
Edit Profile
</h1>
</div>

{profileState === "loading" && <p className="text-gray-500">Loading profile...</p>}

{profileState === "failed" && (
<StatusMessage onRetry={loadProfile}>{t("loadFailed")}</StatusMessage>
)}

{profileState === "ready" && (
<form onSubmit={handleSubmit} className="space-y-4">

<div>

<label className="block text-sm font-medium">
First Name
</label>

<input
name="first_name"
value={form.first_name}
onChange={handleChange}
className="w-full border px-3 py-2 rounded"
/>

</div>


<div>

<label className="block text-sm font-medium">
Last Name
</label>

<input
name="last_name"
value={form.last_name}
onChange={handleChange}
className="w-full border px-3 py-2 rounded"
/>

</div>


<div>

<label className="block text-sm font-medium">
Phone
</label>

<input
name="phone"
value={form.phone}
onChange={handleChange}
className="w-full border px-3 py-2 rounded"
/>

</div>


<div>

<label className="block text-sm font-medium">
Location
</label>

<input
name="location"
value={form.location}
onChange={handleChange}
className="w-full border px-3 py-2 rounded"
/>

</div>


<div>

<label className="block text-sm font-medium" htmlFor="city">
{t("cityLabel")}
</label>

<input
id="city"
name="city"
value={form.city}
onChange={handleChange}
className="w-full border px-3 py-2 rounded"
/>

</div>


<div>

<label className="block text-sm font-medium" htmlFor="postcode">
{t("postcodeLabel")}
</label>

<input
id="postcode"
name="postcode"
value={form.postcode}
onChange={handleChange}
className="w-full border px-3 py-2 rounded"
/>

</div>


{saveError && <StatusMessage>{t("saveFailed")}</StatusMessage>}

<button
type="submit"
disabled={loading}
className="bg-blue-600 text-white px-6 py-2 rounded disabled:opacity-50"
>

{loading ? "Saving..." : "Save Changes"}

</button>

</form>
)}

</div>

)

}

export default EditProfile
