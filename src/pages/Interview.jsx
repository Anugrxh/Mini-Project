import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Camera,
  Mic,
  MicOff,
  CameraOff,
  Play,
  Loader2,
  Home,
  Bot,
  Send,
  ArrowRight,
} from 'lucide-react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { useAuth } from '../contexts/AuthContext'// Assuming you have AuthContext for user info

const Interview = () => {
  const navigate = useNavigate()
  const { user } = useAuth() // Get user from context
  const videoRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const recordedChunksRef = useRef([])

  const [interviewData, setInterviewData] = useState(null)
  const [questions, setQuestions] = useState([])
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [answer, setAnswer] = useState('')

  const [isCameraOn, setIsCameraOn] = useState(false)
  const [isMicOn, setIsMicOn] = useState(false)
  const [stream, setStream] = useState(null)
  const [isRecording, setIsRecording] = useState(false)
  
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // 1. Load interview details from localStorage on component mount
  useEffect(() => {
    try {
      const storedInterview = localStorage.getItem('current_interview')
      if (!storedInterview) {
        toast.error('No active interview session found.')
        navigate('/')
        return
      }
      const data = JSON.parse(storedInterview)
      setInterviewData(data)
      fetchQuestions(data.id)
    } catch (error) {
      toast.error('Failed to parse interview data.')
      navigate('/')
    }
  }, [navigate])
  
  // 2. Fetch all questions for the interview
  const fetchQuestions = async (id) => {
    setIsLoading(true)
    try {
      const res = await axios.get(
        `http://127.0.0.1:8000/api/questions/list/${id}/`,
        {
          headers: { Authorization: `Bearer ${user.access}` },
        }
      )
      if (res.data && res.data.length > 0) {
        setQuestions(res.data)
      } else {
        toast.error('No questions were generated for this interview.')
        navigate('/')
      }
    } catch (error) {
      console.error('Failed to fetch questions:', error)
      toast.error(error.response?.data?.detail || 'Could not load questions.')
      navigate('/')
    } finally {
      setIsLoading(false)
    }
  }

  // 3. Handle answer submission
  const handleSubmitAnswer = async () => {
    if (!answer) {
      toast.error('Please provide an answer.')
      return
    }

    setIsSubmitting(true)
    stopRecording() // Stop recording if it's active

    const questionId = questions[currentQuestionIndex]?.id
    
    const formData = new FormData()
    formData.append('question', questionId)
    formData.append('text', answer)

    // Append video file if available
    if (recordedChunksRef.current.length > 0) {
      const videoBlob = new Blob(recordedChunksRef.current, { type: 'video/webm' })
      formData.append('video', videoBlob, `answer_${questionId}.webm`)
      recordedChunksRef.current = [] // Clear chunks after creating blob
    }

    try {
      await axios.post('http://127.0.0.1:8000/api/questions/answer/', formData, {
        headers: {
          Authorization: `Bearer ${user.access}`,
          'Content-Type': 'multipart/form-data',
        },
      })
      toast.success(`Answer to Q${currentQuestionIndex + 1} submitted!`)
      
      // Move to next question or end interview
      if (currentQuestionIndex < questions.length - 1) {
        setCurrentQuestionIndex(prev => prev + 1)
        setAnswer('')
      } else {
        toast.success('Congratulations! You have completed the interview.', { duration: 4000 })
        localStorage.removeItem('current_interview')
        navigate(`/analytics/${interviewData.id}`) // Navigate to a feedback page
      }
    } catch (error) {
      console.error('Failed to submit answer:', error)
      toast.error(error.response?.data?.detail || 'Submission failed. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  // --- Media Controls ---

  const setupStream = async (video, audio) => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ video, audio })
      setStream(mediaStream)
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream
      }
      return mediaStream
    } catch (err) {
      toast.error('Permissions for camera/microphone were denied.')
      return null
    }
  }

  const toggleCamera = async () => {
    if (isCameraOn) {
      stream?.getVideoTracks().forEach(track => track.stop())
      setIsCameraOn(false)
    } else {
      await setupStream(true, isMicOn)
      setIsCameraOn(true)
    }
  }

  const toggleMic = async () => {
    if (stream) {
      stream.getAudioTracks().forEach(track => track.enabled = !isMicOn)
      setIsMicOn(!isMicOn)
    } else {
      await setupStream(isCameraOn, true)
      setIsMicOn(true)
    }
  }
  
  const startRecording = async () => {
    if (!stream) {
      const newStream = await setupStream(true, true)
      if (!newStream) return
      setIsCameraOn(true)
      setIsMicOn(true)
    }
    
    setIsRecording(true)
    recordedChunksRef.current = []
    mediaRecorderRef.current = new MediaRecorder(stream, { mimeType: 'video/webm' })
    mediaRecorderRef.current.ondataavailable = (e) => {
      if (e.data.size > 0) {
        recordedChunksRef.current.push(e.data)
      }
    }
    mediaRecorderRef.current.start()
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop()
    }
    setIsRecording(false)
  }

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-dark-900 text-white">
        <Loader2 className="w-12 h-12 animate-spin text-primary-500 mb-4" />
        <p className="text-xl">Loading Your Interview...</p>
      </div>
    )
  }

  const currentQuestion = questions[currentQuestionIndex]
  const progressPercentage = ((currentQuestionIndex + 1) / questions.length) * 100

  return (
    <div className="min-h-screen bg-dark-900 text-white flex flex-col p-4 md:p-8">
      {/* Header */}
      <header className="flex justify-between items-center w-full mb-6">
        <div className="flex items-center gap-3">
          <Bot className="w-8 h-8 text-primary-500" />
          <h1 className="text-2xl font-bold">
            {interviewData?.field || 'Technical'} Interview
          </h1>
        </div>
        <button onClick={() => navigate('/')} className="btn-secondary flex items-center gap-2">
          <Home size={18} /> End & Go Home
        </button>
      </header>
      
      <div className="w-full bg-dark-800 rounded-full h-2.5 mb-6">
        <div className="bg-primary-500 h-2.5 rounded-full" style={{ width: `${progressPercentage}%` }}></div>
      </div>
      
      <div className="flex-grow grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Panel: Question & Answer */}
        <div className="lg:col-span-2 bg-dark-800 p-6 rounded-2xl flex flex-col">
          <div className="mb-4">
            <p className="text-primary-400 font-semibold">Question {currentQuestionIndex + 1} of {questions.length}</p>
            <h2 className="text-2xl md:text-3xl font-bold mt-2">
              {currentQuestion?.text}
            </h2>
          </div>
          
          <textarea
            className="w-full flex-grow bg-dark-700 border border-dark-600 rounded-lg p-4 text-white placeholder-dark-400 focus:ring-2 focus:ring-primary-500 transition-all duration-200 resize-none"
            placeholder="Type your answer here..."
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            disabled={isSubmitting}
          />
        </div>

        {/* Right Panel: Video & Controls */}
        <div className="bg-dark-800 p-6 rounded-2xl flex flex-col items-center justify-between">
          <div className="w-full aspect-video bg-black rounded-lg overflow-hidden">
            <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
          </div>
          
          <div className="w-full space-y-4 mt-4">
            <div className="flex justify-center gap-3">
              <button onClick={toggleCamera} className={`btn-icon ${isCameraOn ? 'bg-primary-500' : 'bg-dark-600'}`}>
                {isCameraOn ? <Camera size={20} /> : <CameraOff size={20} />}
              </button>
              <button onClick={toggleMic} className={`btn-icon ${isMicOn ? 'bg-primary-500' : 'bg-dark-600'}`}>
                {isMicOn ? <Mic size={20} /> : <MicOff size={20} />}
              </button>
            </div>

            <button
              onClick={isRecording ? stopRecording : startRecording}
              className={`w-full py-3 rounded-lg font-semibold flex items-center justify-center gap-2 transition-all duration-200 ${
                isRecording
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-green-600 hover:bg-green-700'
              }`}
            >
              <div className={`w-3 h-3 rounded-full ${isRecording ? 'bg-white animate-pulse' : 'bg-white'}`}></div>
              {isRecording ? 'Stop Recording' : 'Record Answer'}
            </button>

            <button
              onClick={handleSubmitAnswer}
              disabled={isSubmitting}
              className="w-full btn-primary flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="animate-spin" size={20} /> Submitting...
                </>
              ) : (
                <>
                  {currentQuestionIndex < questions.length - 1 ? 'Submit & Next Question' : 'Finish Interview'}
                  <ArrowRight size={20} />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Interview