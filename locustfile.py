from locust import HttpUser, task, between
import random
import string

def random_id(length=6):
    return ''.join(random.choice(string.ascii_letters) for _ in range(length))

class ApiLoadTest(HttpUser):
    host = "http://localhost:3000"   # ✅ added host
    wait_time = between(1, 3)        # think time between requests

    @task
    def full_crud_cycle(self):
        collection = "users"
        doc_id = random_id()

        # 1) Create
        self.client.post("/create", json={
            "collection": collection,
            "id": doc_id,
            "data": {"name": "Tester", "role": "dummy"}
        })

        # 2) Read
        self.client.get(f"/read/{collection}/{doc_id}")

        # 3) Update
        self.client.put("/update", json={
            "collection": collection,
            "id": doc_id,
            "data": {"role": "updated"}
        })

        # 4) Delete
        self.client.delete(f"/delete/{collection}/{doc_id}")
