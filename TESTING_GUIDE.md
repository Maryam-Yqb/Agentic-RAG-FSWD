# Testing Guide for New Features

## 🧪 How to Test the Improvements

### Prerequisites
1. Backend server running: `uvicorn app.main:app --reload --port 8000`
2. Frontend server running: `npm run dev`
3. Indexes populated (1618 documents indexed)

---

## Test 1: Clickable Citations

### Steps:
1. Open http://localhost:5173
2. Log in to your account
3. Ask: **"Tell me about World War II"**
4. Wait for the response with citations at the bottom
5. **Click on any citation badge** (e.g., `[1] World War II.docx`)
6. A modal should appear showing:
   - Source number and document name
   - Document type badge (docx/pdf/txt)
   - Text excerpt from that source (first 500 chars)
7. Click outside modal or the × button to close
8. Try clicking other citations

### Expected Result:
✅ Citations are clickable buttons with hover effect (color changes to indigo)  
✅ Modal opens smoothly with source details  
✅ Text excerpt is readable and relevant  
✅ Modal closes when clicking outside or ×  

### What to Check:
- [ ] Citation buttons have border and change color on hover
- [ ] Modal is centered and readable
- [ ] Close button (×) works
- [ ] Can click multiple citations in same message
- [ ] Modal shows correct source information

---

## Test 2: UI Improvements (Less Rounded)

### Steps:
1. Look at the chat interface
2. Compare the roundness of:
   - Message bubbles
   - Input field
   - Send button
   - Citation badges
   - Sidebar items

### Expected Result:
✅ Everything should look more professional with subtle rounded corners  
✅ Not overly "bubbly" or "toy-like"  
✅ More business/enterprise appearance  

### What to Check:
- [ ] Message bubbles are `rounded-lg` (not `rounded-2xl`)
- [ ] Input field has visible border with `rounded-lg`
- [ ] Send button is `rounded-lg`
- [ ] Citation modal is `rounded-lg`
- [ ] Overall look is cleaner and more professional

---

## Test 3: Copy to Clipboard

### Steps:
1. Get a response from the assistant
2. Look for "📋 Copy" button below the message
3. Click the copy button
4. Button should change to "✓ Copied!" for 2 seconds
5. Paste (Ctrl+V) in a text editor
6. Content should match the assistant's response

### Expected Result:
✅ Copy button appears below assistant messages  
✅ Clicking copies the message content  
✅ Button shows confirmation ("✓ Copied!")  
✅ Pasted text matches original  

### What to Check:
- [ ] Copy button visible on assistant messages only (not user messages)
- [ ] Button text changes on click
- [ ] Clipboard contains correct text
- [ ] Works for messages with markdown formatting

---

## Test 4: Animated Typing Indicator

### Steps:
1. Send a new message: **"What happened in 1944?"**
2. Watch the area below the last message
3. You should see:
   - 3 bouncing indigo dots (●●●)
   - Status text next to them (e.g., "Rewriting query...", "Searching knowledge base...")

### Expected Result:
✅ Three dots with staggered bounce animation  
✅ Smooth, professional loading indicator  
✅ Status text updates as processing progresses  
✅ Replaces old static text indicator  

### What to Check:
- [ ] Dots are visible and bouncing
- [ ] Animation is smooth (not jumpy)
- [ ] Status text is readable
- [ ] Indicator disappears when response starts streaming

---

## Test 5: Enhanced Empty State

### Steps:
1. Click "+ New Chat" in sidebar
2. Look at the main chat window
3. You should see:
   - Large 💬 emoji
   - "Ask me anything" heading
   - Description text about Wikipedia knowledge base

### Expected Result:
✅ Attractive welcome screen instead of plain text  
✅ Centered and visually appealing  
✅ Invites user to start chatting  

### What to Check:
- [ ] Emoji displays correctly
- [ ] Text is centered
- [ ] Looks professional and welcoming
- [ ] Disappears when first message is sent

---

## Test 6: Improved Input Field

### Steps:
1. Look at the bottom input area
2. Check the styling:
   - Border should be visible (neutral-700)
   - Focus state should highlight border (indigo-500)
3. Start typing a message
4. Send the message
5. During streaming:
   - Input should be grayed out and disabled
   - Send button should show "..." and be disabled
6. After response completes:
   - Input should re-enable
   - Send button shows "Send" again

### Expected Result:
✅ Input has clear border (not borderless)  
✅ Border highlights on focus  
✅ Proper disabled states during streaming  
✅ Helper text visible: "Press Enter to send • Shift+Enter for new line"  

### What to Check:
- [ ] Border visible in default state
- [ ] Border color changes on focus (becomes indigo)
- [ ] Input disabled during streaming (cursor: not-allowed)
- [ ] Send button disabled when input is empty
- [ ] Helper text is visible and readable

---

## Test 7: Overall UX Flow

### Steps:
1. Complete chat workflow:
   - Start new chat
   - Ask: "Tell me about the 1944 Romanian coup d'état"
   - Wait for response
   - Click citations to view sources
   - Copy the response
   - Ask follow-up: "What were the consequences?"
   - Check that history is maintained

### Expected Result:
✅ Smooth, uninterrupted conversation flow  
✅ All features work together seamlessly  
✅ No UI bugs or glitches  
✅ Professional appearance throughout  

### What to Check:
- [ ] Messages align correctly (user right, assistant left)
- [ ] Scrolling works smoothly
- [ ] Citations appear after response completes
- [ ] Copy button works on all messages
- [ ] Context is maintained across messages
- [ ] Sidebar updates with conversation title

---

## 🐛 Common Issues and Fixes

### Issue: Citations don't show text excerpt
**Cause**: Backend not sending text data  
**Fix**: Make sure backend is restarted after changes to `generator.py`

### Issue: Modal doesn't close
**Cause**: Click event not propagating correctly  
**Fix**: Check browser console for errors

### Issue: Copy button doesn't work
**Cause**: Clipboard API not available (requires HTTPS or localhost)  
**Fix**: Ensure you're on localhost or use HTTPS

### Issue: Animations are jumpy
**Cause**: Browser performance or missing Tailwind classes  
**Fix**: Check that Tailwind CSS is properly loaded

### Issue: Input stays disabled
**Cause**: Streaming state not resetting properly  
**Fix**: Check browser console, may need to refresh page

---

## 📸 Before & After Comparison

### Before:
- ❌ Citations were static text spans (not clickable)
- ❌ Excessive rounding everywhere (rounded-2xl, rounded-xl)
- ❌ No copy functionality
- ❌ Basic text loading indicator
- ❌ Plain text empty state

### After:
- ✅ Citations are clickable buttons with modal preview
- ✅ Professional rounded corners (rounded-lg, rounded-md)
- ✅ Copy button with confirmation
- ✅ Animated bouncing dots indicator
- ✅ Attractive welcome screen

---

## 🎯 Success Criteria

All tests pass if:
- [x] Citations are clickable and show source text
- [x] UI looks more professional (less "toy-like")
- [x] Copy to clipboard works
- [x] Typing indicator animates smoothly
- [x] Empty state is attractive
- [x] Input field has proper states
- [x] No console errors
- [x] No visual glitches
- [x] Conversation flow is smooth

---

## 📝 User Feedback Questions

After testing, consider asking users:

1. **Citations**: "Is it helpful to see the source text when you click citations?"
2. **UI Style**: "Does the interface look more professional now?"
3. **Copy Feature**: "Do you use the copy button? Is it easy to find?"
4. **Loading**: "Is it clear when the system is processing your request?"
5. **Overall**: "What else would make this chatbot more useful?"

---

## 🚀 Next Testing Phase

Once these features are validated:
1. Test with multiple users simultaneously
2. Test edge cases (very long messages, special characters)
3. Test on different browsers (Chrome, Firefox, Safari)
4. Test on mobile devices
5. Load testing with many concurrent conversations

---

## 📊 Metrics to Track

- **Citation Click Rate**: How often users click citations
- **Copy Usage**: How often copy button is used
- **Average Session Length**: Time spent in chat
- **Messages Per Session**: Engagement level
- **Error Rate**: How often errors occur

These metrics will help prioritize future improvements!
