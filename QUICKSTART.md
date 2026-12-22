# ⚡ Quick Start Guide - Testing New Features

## 🎯 5-Minute Test

### Step 1: Start Servers (2 minutes)

**Terminal 1 - Backend**:
```bash
cd "d:\RapidsAI_tasks\New folder\agentic-rag-wiki\backend"
uvicorn app.main:app --reload --port 8000
```
Wait for: `INFO: Application startup complete.`

**Terminal 2 - Frontend**:
```bash
cd "d:\RapidsAI_tasks\New folder\agentic-rag-wiki\frontend"
npm run dev
```
Wait for: `Local: http://localhost:5173/`

---

### Step 2: Open Browser (30 seconds)

1. Go to: **http://localhost:5173**
2. Log in with your credentials
3. You should see the chat interface

---

### Step 3: Test Clickable Citations (1 minute)

1. Click **"+ New Chat"** button
2. Type: **"Tell me about World War II"**
3. Press **Enter** or click **Send**
4. Watch the **bouncing dots animation** (●●●) while it processes
5. When response appears, look at the bottom
6. You'll see badges like: `[1] World War II.docx` `[2] 1944 Romanian coup d'état.docx`
7. **Click any badge**
8. A modal should pop up showing:
   - Source document name
   - Document type
   - Text excerpt from that source

**✓ Success**: Modal opens and shows source text!

---

### Step 4: Test Copy Feature (30 seconds)

1. Look below the assistant's message
2. Find the **"📋 Copy"** button
3. Click it
4. It should change to **"✓ Copied!"** for 2 seconds
5. Open Notepad or any text editor
6. Press **Ctrl+V** to paste
7. The assistant's response should appear

**✓ Success**: Response copied to clipboard!

---

### Step 5: Check UI Improvements (1 minute)

Look at these elements and verify they're not overly rounded:

- **Message bubbles** - Should have subtle corners (not super round)
- **Input field** - Should have visible border and moderate rounding
- **Send button** - Professional rounding, not circular
- **Citation badges** - Slightly rounded, not pill-shaped
- **Overall feel** - More professional, less "toy-like"

**✓ Success**: UI looks clean and professional!

---

## 🎨 Visual Checklist

### What You Should See

#### Empty Chat State
```
┌───────────────────────────────────┐
│                                    │
│              💬                    │
│        Ask me anything             │
│   Grounded in the Wikipedia        │
│      knowledge base...             │
│                                    │
└───────────────────────────────────┘
```

#### While Processing
```
┌───────────────────────────────────┐
│  ● ● ●  Searching knowledge base  │
│      and generating answer...      │
└───────────────────────────────────┘
```

#### Message with Citations
```
┌───────────────────────────────────┐
│ World War II was a global         │
│ conflict that lasted from         │
│ 1939 to 1945...                   │
│                                    │
│ 📋 Copy                           │
│                                    │
│ [1] World War II.docx             │
│ [2] 1944 Romanian coup d'état.docx│
└───────────────────────────────────┘
     ↑ Click to see source text
```

#### Citation Modal
```
┌─────────────────────────────────────────┐
│ Source 1                            ×   │
│ World War II.docx                       │
├─────────────────────────────────────────┤
│                                          │
│ [docx]                                   │
│                                          │
│ World War II was a global conflict      │
│ that lasted from 1939 to 1945,          │
│ involving most of the world's nations   │
│ and resulting in over 70 million        │
│ fatalities...                            │
│                                          │
└─────────────────────────────────────────┘
     ↑ Click outside or × to close
```

---

## 🚀 Test All Features in One Flow

### Complete Test Sequence (3 minutes)

1. **Start**: Click "+ New Chat"
2. **Observe**: See welcome screen with 💬 emoji
3. **Type**: "What was World War II?"
4. **Watch**: Bouncing dots animation
5. **Read**: Response appears word by word
6. **Click**: First citation badge → Modal opens
7. **Read**: Source text excerpt in modal
8. **Close**: Click × or outside modal
9. **Click**: Second citation badge → Modal opens again
10. **Close**: Modal
11. **Click**: 📋 Copy button → Shows "✓ Copied!"
12. **Paste**: Ctrl+V in text editor → Verify content
13. **Type**: Follow-up question: "Tell me about the 1944 Romanian coup"
14. **Repeat**: Steps 4-12 for second question

**✓ All features working!** 🎉

---

## 🐛 Common Issues & Quick Fixes

### Issue: Citations are not clickable
**Symptom**: Badges are static text, no hover effect  
**Fix**: 
```bash
# Frontend may not have rebuilt
cd frontend
npm run build
npm run dev
```

### Issue: Modal doesn't show text
**Symptom**: Modal opens but no excerpt shown  
**Fix**: 
```bash
# Backend needs restart to load new generator.py
cd backend
# Press Ctrl+C to stop
uvicorn app.main:app --reload --port 8000
```

### Issue: Copy button not working
**Symptom**: Nothing happens when clicking copy  
**Fix**: 
- Ensure you're on `localhost:5173` (not `127.0.0.1`)
- Check browser console for clipboard errors
- Try a different browser (Chrome/Edge recommended)

### Issue: No citations appear
**Symptom**: Response has no citations at bottom  
**Fix**: 
- Question may be answered directly (no RAG needed)
- Try: "Tell me about World War II" (guaranteed to use RAG)

### Issue: Bouncing dots not animating
**Symptom**: Dots visible but not moving  
**Fix**: 
- Hard refresh: Ctrl+Shift+R
- Check if Tailwind CSS loaded properly

---

## 📊 Feature Comparison Table

| Feature | Before | After |
|---------|--------|-------|
| **Citations** | Static text | ✅ Clickable with modal |
| **Source Text** | Not visible | ✅ Shows 500 char excerpt |
| **Copy Response** | Manual select + copy | ✅ One-click copy button |
| **Loading State** | Static text | ✅ Animated bouncing dots |
| **Empty State** | Plain text | ✅ Attractive welcome screen |
| **UI Style** | Very rounded | ✅ Professional rounding |
| **Input Border** | Invisible | ✅ Visible with focus state |
| **Button Feedback** | None | ✅ "..." while processing |

---

## 🎯 Expected Behavior

### Clickable Citations ✓
- **Hover**: Button background lightens, text becomes indigo
- **Click**: Modal opens smoothly with overlay
- **Content**: Shows source name, type, and text excerpt
- **Close**: Click × or outside modal to close

### Copy Feature ✓
- **Visible**: Small button below assistant messages
- **Click**: Text copied to clipboard
- **Feedback**: Button text changes to "✓ Copied!"
- **Duration**: Resets to "📋 Copy" after 2 seconds

### Typing Indicator ✓
- **Appearance**: Three indigo dots (●●●)
- **Animation**: Staggered bounce effect
- **Status**: Text updates as processing progresses
- **Removal**: Disappears when response starts

### Input Field ✓
- **Border**: Visible gray border (neutral-700)
- **Focus**: Border turns indigo when clicked
- **Disabled**: Grayed out during processing
- **Helper**: Shows "Press Enter to send" below

---

## 📝 Quick Troubleshooting Commands

```bash
# Check if backend is running
curl http://localhost:8000/docs

# Check if frontend is running  
curl http://localhost:5173

# Check database indexes
cd backend
python check_index.py

# Rebuild frontend
cd frontend
npm run build

# Restart backend with clean start
cd backend
# Kill existing process if needed
uvicorn app.main:app --reload --port 8000
```

---

## 🎓 What to Look For

### Good Signs ✅
- Citations have hover effect (background changes)
- Modal appears centered with smooth fade-in
- Copy button visible and functional
- Dots animate smoothly (not jumpy)
- Input field has visible border
- Send button shows "..." when processing
- No console errors (press F12)

### Bad Signs ❌
- Citations are plain text (no hover)
- Modal doesn't appear when clicking
- Copy does nothing
- Dots are static
- Input looks borderless
- Console shows errors

---

## 📚 More Information

### Full Documentation
- **IMPROVEMENTS.md** - All features + 20+ future ideas
- **TESTING_GUIDE.md** - Comprehensive testing steps
- **FEATURE_SUMMARY.md** - Technical implementation details
- **README_UPDATES.md** - Complete overview
- **ARCHITECTURE.md** - System architecture & data flow

### Test Queries to Try
1. "Tell me about World War II"
2. "What was the 1944 Romanian coup d'état?"
3. "Explain artificial intelligence"
4. "What is the solar system?"
5. "Tell me about climate change"

---

## ✨ Success Criteria

You can confirm everything works if:

1. ✅ Citations are clickable and show source text
2. ✅ Modal opens/closes smoothly
3. ✅ Copy button copies message content
4. ✅ Bouncing dots animate during processing
5. ✅ Welcome screen appears on new chat
6. ✅ UI looks professional (not overly rounded)
7. ✅ Input field has clear borders and states
8. ✅ No JavaScript errors in console

**All checked? You're ready to go! 🚀**

---

## 🎉 Next Steps

After verifying everything works:

1. **Share with users** - Get feedback on new features
2. **Read IMPROVEMENTS.md** - See 20+ ideas for enhancements
3. **Plan next features** - Pick from high-priority list
4. **Monitor usage** - Track citation clicks, copy usage
5. **Iterate** - Improve based on user feedback

---

## 📞 Need Help?

1. Check browser console (F12) for errors
2. Review server logs for backend issues
3. Verify indexes: `python check_index.py`
4. Read documentation files for details
5. Test in different browser if issues persist

**Happy testing! 💬✨**
