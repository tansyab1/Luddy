# Câu chữ cần chủ dự án duyệt

Các câu dưới đây hiện trên giao diện Luddy nhưng không có trong tài liệu đã duyệt nào. Danh sách do một script lập ngày 2026-12-29, bằng cách so `src/shared/i18n/en` với `docs/design`, `docs/product`, `docs/architecture` và `specs`. Script chỉ so chữ, nên có thể sót một câu trùng chữ với tài liệu ở chỗ khác.

**Trạng thái: chủ dự án duyệt hết ngày 2026-12-29**, gồm cả hai câu ở mục 2. Câu trả lời là "OK" cho câu hỏi có duyệt hết hay muốn đổi số nào.

## 1. Cần đọc kỹ

Các câu này hứa điều gì đó về riêng tư, chi phí, an toàn, hoặc đứng trước một thao tác xóa.

| Số | Câu trên giao diện | Ghi chú |
|---|---|---|
| 1 | This draft may repeat words from one of your writing samples. Check it before you use it. | MỚI. Cảnh báo ở draft chép mẫu văn. "May" vì cảnh báo vẫn ở đó sau khi draft được sửa |
| 2 | Text you select or paste is sent as it is, including any names. | MỚI. Điểm 4 của consent, ở bản không có in-page mode |
| 3 | Deletes all that is listed above, all drafts and research, and the site access that you gave Luddy. Luddy then starts as if it were new. | Nút xóa tất cả |
| 4 | Not everything could be deleted. Try again. If it fails again, removing Luddy from Chrome deletes its data. | Khi xóa tất cả bị lỗi |
| 5 | Counts only, with no post, draft or name. Luddy sends this to nobody. | Cam kết riêng tư về file thống kê |
| 6 | Based on ${provider}'s summary of these pages. Open a source to check. | Nhãn fact-check, bạn đã đồng ý giữ ngày 2026-12-29 |
| 7 | No search ran, so Luddy has not checked these. A model's memory is not evidence. | Khi có danh sách claim nhưng chưa kiểm tra |
| 8 | Queries go to ${service}, which may charge you for each search. | Chi phí |
| 9 | Listing the claims takes 1 AI request. | Chi phí |
| 10 | The test sends a short fixed message and no LinkedIn content. It may cost a fraction of a cent on a paid account. | Chi phí. Con số chưa được kiểm chứng với tài khoản thật |
| 11 | The test asks for your account's usage. It sends no search and no LinkedIn content. | Riêng tư |
| 12 | This Ollama is on another computer. Text leaves this device. | Riêng tư |
| 13 | Give Ollama this setting. It allows Luddy and nothing else. | Cam kết về an toàn |
| 14 | Cloud. Google requires paid services in the EEA, Switzerland and the UK; elsewhere, content on its unpaid service may be reviewed by people. | Nói về điều khoản của Google. Gemini không có trong bản đầu |
| 15 | These drafts will be deleted. This cannot be undone. | Hỏi trước khi xóa |
| 16 | These results are for another text. The drafts that you changed will be deleted. | Hỏi trước khi xóa |
| 17 | This deletes your voice profile, and what you have not saved on this page. Drafts then use the post's language and a neutral tone. | Hỏi trước khi xóa |
| 18 | It will be deleted from this device. Research will list claims without checking them. | Hỏi trước khi xóa key tìm kiếm |

## 2. Hai câu đề xuất, đã đưa vào code ở db0c9da

| Số | Câu đề xuất | Thay cho |
|---|---|---|
| 19 | Luddy is off on LinkedIn pages with private messages. | "Luddy is off on LinkedIn messages.", câu cũ không đúng lắm ở trang lời mời |
| 20 | This draft has only links, so there is nothing to change. | "Luddy could not use this request. Nothing was sent.", hiện ra khi sửa một draft chỉ có link |

## 3. Câu còn lại, đọc lướt được

### Chung

| Số | Câu trên giao diện | Ghi chú |
|---|---|---|
| 21 | ${title} – Luddy setup |  |
| 22 | Skip to content |  |
| 23 | What Luddy does with your data |  |
| 24 | Discard your changes? |  |
| 25 | You have changes on this page that are not saved. |  |
| 26 | Discard changes |  |

### Quyền riêng tư và dữ liệu

| Số | Câu trên giao diện | Ghi chú |
|---|---|---|
| 27 | If you delete it, this provider stops working. |  |
| 28 | Luddy does not use it, so deleting it changes nothing else. |  |
| 29 | If you delete it, Research lists claims only. |  |
| 30 | If you delete them, setup asks again. Saved keys stay until you delete them. Keys that you only tried are deleted too. |  |
| 31 | If you delete it, drafts use the defaults. |  |
| 32 | If you delete it, Luddy turns off at once. |  |
| 33 | They hold no content. If you delete them, the counts restart. |  |
| 34 | If you delete it, it stays “not recorded”. |  |
| 35 | Used once to work out the line above. It is never exported. If you delete it now, that line cannot be worked out. |  |
| 36 | Tried, not saved |  |
| 37 | Tried, not saved: ends in ${last4} |  |
| 38 | Tried, not saved: damaged |  |
| 39 | Search notice accepted |  |
| 40 | Search notice not accepted yet |  |
| 41 | First drafts within 24 hours: no |  |
| 42 | First drafts within 24 hours: not recorded yet |  |
| 43 | AI in use |  |
| 44 | Also set up |  |
| 45 | Connection tests that worked |  |
| 46 | Sets of drafts shown |  |
| 47 | Research results shown |  |
| 48 | Sets used by inserting |  |
| 49 | Sets used by copying |  |
| 50 | Requests completed |  |
| 51 | Requests failed or cancelled |  |
| 52 | This entry is damaged and cannot be read. Delete it. |  |
| 53 | You agreed on ${date}. |  |
| 54 | You have not agreed, so Luddy is off. |  |
| 55 | Consent withdrawn. Luddy is off. |  |
| 56 | Your consent could not be withdrawn. Try again. |  |
| 57 | This will be deleted: |  |
| 58 | Site access that you gave Luddy |  |
| 59 | Drafts and research in memory |  |

### Draft

| Số | Câu trên giao diện | Ghi chú |
|---|---|---|
| 60 | What do you want to write? |  |
| 61 | Leave an empty line between two comments. |  |
| 62 | Three drafts are ready. |  |
| 63 | This change was not saved. Copy the text to keep it. |  |
| 64 | [add your own link] |  |
| 65 | Making this draft shorter |  |
| 66 | Changing the tone of this draft |  |
| 67 | Tone changed. |  |
| 68 | New tone |  |
| 69 | Choose a tone first. |  |
| 70 | Fill ${count} gaps before you use this: ${gap} |  |
| 71 | The new text will replace yours. |  |
| 72 | The drafts were deleted. |  |
| 73 | The drafts could not be deleted. Try again. |  |
| 74 | Keep my text |  |
| 75 | Use new text |  |
| 76 | Keep drafts |  |
| 77 | Discard drafts |  |

### Draft từ findings

| Số | Câu trên giao diện | Ghi chú |
|---|---|---|
| 78 | Choose the findings that the drafts may use |  |
| 79 | Use claim ${number} in the drafts |  |
| 80 | Adds the first source of each finding below each draft. |  |
| 81 | 1 source link was left out because it does not fit. |  |
| 82 | ${count} source links were left out because they do not fit. |  |
| 83 | Draft with findings |  |
| 84 | Draft with 1 finding |  |

### Card trong trang LinkedIn (không có trong bản đầu)

| Số | Câu trên giao diện | Ghi chú |
|---|---|---|
| 85 | Access to linkedin.com: none |  |
| 86 | Luddy could not load this card. Close it and try again. |  |
| 87 | Luddy did not answer. Reload this page, then open Luddy again. |  |
| 88 | That did not open. Choose Luddy in Chrome's toolbar. |  |
| 89 | Luddy can no longer find this post on the page. |  |
| 90 | This tab has other drafts that you edited. Keep or discard them in the side panel first. |  |
| 91 | Luddy cannot tell which reply box belongs to the comment you selected. Copy the draft and paste it yourself. |  |
| 92 | Show text to send |  |
| 93 | Hide text to send |  |
| 94 | Change comment |  |

### Chọn chế độ

| Số | Câu trên giao diện | Ghi chú |
|---|---|---|
| 95 | Saving did not finish. Choose Save choice to try again. |  |

### Side panel

| Số | Câu trên giao diện | Ghi chú |
|---|---|---|
| 96 | What to do |  |
| 97 | This decides what Luddy may access. |  |
| 98 | Luddy could not read the work of this tab. |  |
| 99 | Choose where it appears |  |

### Cài đặt nhà cung cấp AI

| Số | Câu trên giao diện | Ghi chú |
|---|---|---|
| 100 | Your providers |  |
| 101 | No AI is in use. Choose “Use this” beside the one that you want. |  |
| 102 | Not tested |  |
| 103 | Another computer |  |
| 104 | No key is saved. |  |
| 105 | You also entered ${model}${key}. It has not passed a test, so Luddy does not use it. |  |
| 106 | Luddy could not change this. Try again. |  |
| 107 | Luddy could not remove everything. Try again. |  |
| 108 | Delete key |  |
| 109 | Discard this change |  |

### Kết nối nhà cung cấp AI

| Số | Câu trên giao diện | Ghi chú |
|---|---|---|
| 110 | Luddy lists claims but does not check them. |  |
| 111 | A key is saved. Enter another one to replace it. |  |
| 112 | A key that ends in ${last4} is saved. Enter another one to replace it. |  |
| 113 | The key that you entered last has not worked yet. The next test uses it again, unless you enter another one. |  |
| 114 | Until a test works, Luddy goes on with the setup that it had. |  |
| 115 | The key was saved for another address. Enter the key for this one. |  |
| 116 | Sign in to your ${provider} account, create a key under API keys, and copy it here. ${provider} shows it only once. |  |
| 117 | Sign in to your Google account, create a key under API keys, and copy it here. |  |
| 118 | Enter a model. |  |
| 119 | Leave out user names, passwords and everything from # on. |  |
| 120 | Luddy sends nothing to LinkedIn. Enter your AI's address. |  |
| 121 | Luddy could not save this, so nothing was sent. |  |
| 122 | Luddy asks Ollama which models are installed. It sends no text for this. |  |
| 123 | Looking for installed models |  |
| 124 | ${model} (Ollama's cloud) |  |
| 125 | Allow Luddy in Ollama |  |
| 126 | If OLLAMA_ORIGINS already has a value, keep it: add a comma after it, then Luddy's address. |  |
| 127 | Your operating system |  |
| 128 | Open Terminal and see if there is a value already. |  |
| 129 | Set the value. |  |
| 130 | Quit Ollama from the menu bar, then open it again. |  |
| 131 | Quit Ollama from the taskbar. |  |
| 132 | Open Settings, search for environment variables, and choose the ones for your account. |  |
| 133 | Add or edit the variable OLLAMA_ORIGINS. Enter this value, then choose OK. |  |
| 134 | Start Ollama again from the Start menu. |  |
| 135 | Open the settings of the service. A value that is already there is in this file. |  |
| 136 | Add these lines and save. |  |
| 137 | Load the settings and restart Ollama. |  |
| 138 | Find installed models |  |

### Research

| Số | Câu trên giao diện | Ghi chú |
|---|---|---|
| 139 | Select or paste a post's text here. |  |
| 140 | Add the comment text first. |  |
| 141 | Comparing ${counted(total, "claim", "claims")} with their sources |  |
| 142 | Keep drafts |  |
| 143 | Replace drafts |  |

### Dịch vụ tìm kiếm

| Số | Câu trên giao diện | Ghi chú |
|---|---|---|
| 144 | Luddy sends no search queries. |  |
| 145 | Luddy goes on with the source that it had until a test works. |  |
| 146 | See ${service}'s prices |  |
| 147 | Connected. Research now searches with ${service}. |  |
| 148 | Remove the ${service} key? |  |
| 149 | It will be deleted from this device. |  |
| 150 | Remove key |  |

### Thống kê sử dụng

| Số | Câu trên giao diện | Ghi chú |
|---|---|---|
| 151 | The usage counts are damaged and cannot be read. Delete them in the list above. |  |
| 152 | What the file will hold |  |
| 153 | Chrome is saving the file. |  |

### Giọng văn

| Số | Câu trên giao diện | Ghi chú |
|---|---|---|
| 154 | One on each line. |  |
| 155 | Use up to ${limit} phrases. |  |
| 156 | Your voice profile is damaged and cannot be read. Clear it and write it again. |  |
| 157 | Clear your voice? |  |
